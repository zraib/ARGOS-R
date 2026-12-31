// ============================================================================
// IRIS — adaptateur HTTP du centre de communication (ADR 0052)
//
// Tout se fait sous `comms:view` : lire, écrire, joindre un fichier, ouvrir un
// canal privé. Ce n'est pas la matrice qui dit où l'on entre, c'est la fonction
// du compte, tranchée par `CommsService`. Un canal hors de sa portée répond 404.
// ============================================================================

import {
  Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, Res, UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { SkipAudit } from "@/common/decorators/skip-audit.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { CommsService, type ChannelThread, type ChannelView, type CommsView, type FlashRecipient, type MessageHit, type MessageView, type SignalApplied } from "@/modules/comms/application/comms.service";
import { AnswerInvitationDto, CreatePrivateDto, FlashDto, InviteDto, PostMessageDto, ReceiptDto, RenameChannelDto } from "@/modules/comms/http/dto";
import { run } from "@/modules/comms/http/errors";
import { AccountsDirectory, type Contact } from "@/modules/comms/infrastructure/seats";
import { AttachmentsService, MAX_BYTES, type UploadedFileLike } from "@/modules/realtime/attachments.service";

@ApiTags("comms")
@ApiBearerAuth()
@Controller("comms")
export class CommsController {
  constructor(
    private readonly comms: CommsService,
    private readonly accounts: AccountsDirectory,
    private readonly files: AttachmentsService,
  ) {}

  @Get()
  @RequirePermission("comms:view")
  @ApiReturns("CommsView")
  @ApiOperation({
    summary: "Les canaux où ce compte entre, et les invitations qui l'attendent",
    description:
      "Les réseaux de sa fonction, les canaux des opérations qu'il voit, ses conversations directes et ses canaux privés, chacun avec son dernier " +
      "message et le nombre de non lus. `basis` dit à quel titre il y est : membre, au titre du commandement, ou superadministrateur qui contrôle.",
  })
  view(@CurrentUser() user: AuthUser): CommsView {
    return this.comms.view(this.accounts.seatOf(user));
  }

  @Get("directory")
  @RequirePermission("comms:view")
  @ApiReturns("Contact", { array: true })
  @ApiOperation({ summary: "Les comptes que l'on peut joindre, avec leur fonction, leur région et leur opération" })
  directory(@CurrentUser() user: AuthUser): Contact[] {
    return this.accounts.contactsOf(this.accounts.seatOf(user));
  }

  @Get("search")
  @RequirePermission("comms:view")
  @ApiReturns("MessageHit", { array: true })
  @ApiQuery({ name: "q", description: "Deux lettres au moins : un mot, un nom d'auteur, un nom de fichier." })
  @ApiOperation({ summary: "Chercher un message dans tous les canaux que ce compte lit" })
  search(@CurrentUser() user: AuthUser, @Query("q") q?: string): MessageHit[] {
    return this.comms.search(this.accounts.seatOf(user), typeof q === "string" ? q : "");
  }

  @Get("channels/:id")
  @RequirePermission("comms:view")
  @ApiReturns("ChannelThread")
  @ApiQuery({ name: "before", required: false, description: "Rend les messages qui précèdent celui-ci." })
  @ApiOperation({ summary: "Le fil d'un canal : ses derniers messages, ses membres, jusqu'où chacun a lu" })
  @ApiResponse({ status: 404, description: "Canal inconnu, ou que ce compte ne voit pas." })
  thread(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query("before") before?: string): ChannelThread {
    const n = before === undefined ? undefined : Number(before);
    return run(() => this.comms.thread(this.accounts.seatOf(user), id, n !== undefined && Number.isSafeInteger(n) ? n : undefined));
  }

  @Post("channels/:id/messages")
  @RequirePermission("comms:view")
  @ApiReturns("MessageView", { status: 201 })
  @ApiOperation({ summary: "Écrire dans un canal (audité)" })
  @ApiResponse({ status: 403, description: "Le compte lit ce canal sans y participer." })
  @ApiResponse({ status: 409, description: "Canal fermé." })
  post(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: PostMessageDto): MessageView {
    return run(() => this.comms.post(this.accounts.seatOf(user), id, dto));
  }

  @Delete("channels/:id/messages/:messageId")
  @RequirePermission("comms:view")
  @ApiReturns("MessageView")
  @ApiOperation({
    summary: "Supprimer un message que l'on a écrit (audité)",
    description: "Il disparaît pour tous et laisse sa trace dans le fil. Le superadministrateur en lit encore le texte.",
  })
  @ApiResponse({ status: 403, description: "Le message est d'un autre." })
  erase(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId", ParseIntPipe) messageId: number): MessageView {
    return run(() => this.comms.erase(this.accounts.seatOf(user), id, messageId));
  }

  @Post("channels/:id/messages/:messageId/share")
  @RequirePermission("comms:view")
  @ApiReturns("MessageView", { status: 201 })
  @ApiOperation({
    summary: "Porter un message d'un canal militaire dans le canal commun de l'incident (audité)",
    description: "Tout est militaire par défaut. L'auteur partage le sien ; le COIA, l'état-major et le PC FAR partagent ceux de tous.",
  })
  share(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId", ParseIntPipe) messageId: number): MessageView {
    return run(() => this.comms.share(this.accounts.seatOf(user), id, messageId));
  }

  @Post("channels/:id/flash")
  @RequirePermission("flash:create")
  @ApiReturns("MessageView", { status: 201 })
  @ApiOperation({
    summary: "Envoyer un message Flash, que chacun dans le canal doit accuser (audité)",
    description: "Il s'affiche sur l'écran de chaque destinataire jusqu'à son accusé, et l'attend à sa prochaine connexion s'il est absent.",
  })
  @ApiResponse({ status: 400, description: "Texte vide, trop long, ou canal sans autre membre." })
  flash(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: FlashDto): MessageView {
    return run(() => this.comms.flash(this.accounts.seatOf(user), id, dto.txt));
  }

  @Post("channels/:id/messages/:messageId/ack")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("CommsView")
  @ApiOperation({ summary: "Accuser réception d'un message Flash (audité)" })
  @ApiResponse({ status: 404, description: "Ce message n'attend pas l'accusé de ce compte." })
  acknowledge(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId", ParseIntPipe) messageId: number): CommsView {
    return run(() => this.comms.acknowledge(this.accounts.seatOf(user), id, messageId));
  }

  @Get("channels/:id/messages/:messageId/acks")
  @RequirePermission("comms:view")
  @ApiReturns("FlashRecipient", { array: true })
  @ApiOperation({
    summary: "Qui a accusé un message Flash, et qui manque",
    description: "Un compte civil n'y lit pas ceux qui tiennent un moyen militaire.",
  })
  recipients(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId", ParseIntPipe) messageId: number): FlashRecipient[] {
    return run(() => this.comms.recipients(this.accounts.seatOf(user), id, messageId));
  }

  @Post("channels/:id/receipts")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @SkipAudit()
  @ApiReturns("SignalApplied")
  @ApiOperation({ summary: "Dire jusqu'où l'on a reçu, ou lu (non journalisé)" })
  receipt(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: ReceiptDto): SignalApplied {
    return run(() => this.comms.receipt(this.accounts.seatOf(user), id, dto.state, dto.upToId));
  }

  @Post("channels/:id/typing")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @SkipAudit()
  @ApiReturns("SignalApplied")
  @ApiOperation({ summary: "Signaler qu'on écrit, dans une conversation directe ou un canal privé (transitoire, non journalisé)" })
  typing(@CurrentUser() user: AuthUser, @Param("id") id: string): SignalApplied {
    return run(() => this.comms.typing(this.accounts.seatOf(user), id));
  }

  @Post("direct/:matricule")
  @RequirePermission("comms:view")
  @ApiReturns("ChannelView", { status: 201 })
  @ApiOperation({ summary: "Ouvrir la conversation directe avec un compte, ou la retrouver" })
  @ApiResponse({ status: 404, description: "Compte inconnu, ou que l'on ne peut pas joindre." })
  direct(@CurrentUser() user: AuthUser, @Param("matricule") matricule: string): ChannelView {
    return run(() => this.comms.openDirect(this.accounts.seatOf(user), matricule));
  }

  @Post("private")
  @RequirePermission("comms:view")
  @ApiReturns("ChannelView", { status: 201 })
  @ApiOperation({ summary: "Ouvrir un canal privé et y inviter (audité)", description: "Chaque invité accepte ou décline. Seuls les membres et le superadministrateur le lisent." })
  @ApiResponse({ status: 400, description: "Sans nom, sans invité, ou un civil invité dans un canal militaire." })
  createPrivate(@CurrentUser() user: AuthUser, @Body() dto: CreatePrivateDto): ChannelView {
    return run(() => this.comms.createPrivate(this.accounts.seatOf(user), dto));
  }

  @Post("private/:id/invitations")
  @RequirePermission("comms:view")
  @ApiReturns("ChannelView", { status: 201 })
  @ApiOperation({ summary: "Inviter dans un canal privé que l'on tient (audité)" })
  invite(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: InviteDto): ChannelView {
    return run(() => this.comms.invite(this.accounts.seatOf(user), id, dto.matricules));
  }

  @Post("private/:id/answer")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("CommsView")
  @ApiOperation({ summary: "Accepter ou décliner une invitation (audité)" })
  answer(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: AnswerInvitationDto): CommsView {
    return run(() => this.comms.answer(this.accounts.seatOf(user), id, dto.accept));
  }

  @Post("private/:id/leave")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("CommsView")
  @ApiOperation({ summary: "Quitter un canal privé (audité)", description: "Celui qui le tient le laisse au plus ancien membre ; le dernier parti le ferme." })
  leave(@CurrentUser() user: AuthUser, @Param("id") id: string): CommsView {
    return run(() => this.comms.leave(this.accounts.seatOf(user), id));
  }

  @Delete("private/:id/members/:matricule")
  @RequirePermission("comms:view")
  @ApiReturns("ChannelView")
  @ApiOperation({ summary: "Retirer un membre d'un canal privé que l'on tient, ou reprendre une invitation (audité)" })
  remove(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("matricule") matricule: string): ChannelView {
    return run(() => this.comms.remove(this.accounts.seatOf(user), id, matricule));
  }

  @Patch("private/:id")
  @RequirePermission("comms:view")
  @ApiReturns("ChannelView")
  @ApiOperation({ summary: "Renommer un canal privé que l'on tient (audité)" })
  rename(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: RenameChannelDto): ChannelView {
    return run(() => this.comms.rename(this.accounts.seatOf(user), id, dto.name));
  }

  @Post("private/:id/close")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("ChannelView")
  @ApiOperation({ summary: "Fermer un canal privé que l'on tient (audité)", description: "Ses membres le lisent encore ; plus personne n'y écrit." })
  close(@CurrentUser() user: AuthUser, @Param("id") id: string): ChannelView {
    return run(() => this.comms.close(this.accounts.seatOf(user), id));
  }

  // --- pièces jointes ----------------------------------------------------------

  @Post("attachments")
  @RequirePermission("comms:view")
  @ApiReturns("Attachment", { status: 201 })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_BYTES } }))
  @ApiConsumes("multipart/form-data")
  @ApiOperation({
    summary: "Verser un fichier (image, vidéo, document) avant de le joindre à un message",
    description:
      "Ouvert à tous. Liste BLANCHE de types, jamais une liste noire. Le type déclaré est confronté aux premiers octets du fichier. Le fichier est " +
      "écrit sous un identifiant tiré au sort : le nom d'origine ne sert qu'à l'affichage.",
  })
  @ApiResponse({ status: 400, description: "Type refusé, contenu non conforme au type, ou fichier trop volumineux." })
  upload(@UploadedFile() file: UploadedFileLike, @CurrentUser() user: AuthUser) {
    return this.files.store(file, user.username);
  }

  @Get("attachments/:id")
  @RequirePermission("comms:view")
  @ApiOperation({ summary: "Télécharger un fichier joint à un canal que ce compte lit" })
  @ApiResponse({ status: 404, description: "Fichier inconnu, supprimé, ou joint à un canal que ce compte ne voit pas." })
  // Le navigateur ne doit jamais deviner le type à la place de la station.
  @Header("X-Content-Type-Options", "nosniff")
  download(@CurrentUser() user: AuthUser, @Param("id") id: string, @Res() res: Response): void {
    if (!this.comms.opensAttachment(this.accounts.seatOf(user), id)) throw new NotFoundException("Fichier introuvable.");
    const { att, buf } = this.files.read(id);
    res.setHeader("Content-Type", att.mime);
    res.setHeader("Content-Length", String(att.bytes));
    // `inline` pour ce qui s'affiche, `attachment` pour le reste : un document rendu dans la page est une surface d'attaque inutile.
    const inline = att.mime.startsWith("image/") || att.mime.startsWith("video/");
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${att.name}"`);
    res.send(buf);
  }
}
