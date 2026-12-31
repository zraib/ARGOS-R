// ============================================================================
// IRIS — adaptateur HTTP des salles vocales
//
// Chaque canal a sa salle (ADR 0052) : y entre qui peut y écrire, et
// `modules/comms` en décide. Tout se fait donc sous `comms:view`. Un canal hors
// de portée répond 404 ; lu sans y participer, 403.
//
// L'entrée et la sortie sont journalisées par l'intercepteur d'audit global ;
// le micro coupé et les messages de mise en relation ne le sont pas : ce sont
// des signaux, pas des actes.
// ============================================================================

import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { SkipAudit } from "@/common/decorators/skip-audit.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { CommsService } from "@/modules/comms/application/comms.service";
import { AccountsDirectory } from "@/modules/comms/infrastructure/seats";
import { VoiceService, type VoiceBoardView, type VoiceJoined, type VoiceRoomView, type VoiceViewer } from "@/modules/voice/application/voice.service";
import { VoiceForbiddenError, VoiceNotFoundError, VoiceStateError, VoiceValidationError } from "@/modules/voice/domain/room";
import { VoiceJoinDto, VoiceMuteDto, VoiceSessionDto, VoiceSignalDto } from "@/modules/voice/http/dto";

/** Erreurs du domaine → codes HTTP. */
function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof VoiceValidationError) throw new BadRequestException(e.message);
    if (e instanceof VoiceNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof VoiceForbiddenError) throw new ForbiddenException(e.message);
    if (e instanceof VoiceStateError) throw new ConflictException(e.message);
    throw e;
  }
}

@ApiTags("comms")
@ApiBearerAuth()
@Controller("comms/voice")
export class VoiceController {
  constructor(
    private readonly voice: VoiceService,
    private readonly comms: CommsService,
    private readonly accounts: AccountsDirectory,
  ) {}

  private viewerOf(user: AuthUser): VoiceViewer {
    const seat = this.accounts.seatOf(user);
    return { username: user.username, access: (id) => this.comms.callAccess(seat, id) };
  }

  @Get()
  @RequirePermission("comms:view")
  @ApiReturns("VoiceBoardView")
  @ApiOperation({ summary: "Où l'on parle en ce moment, parmi les canaux que ce compte lit, avec les serveurs STUN/TURN à utiliser" })
  board(@CurrentUser() user: AuthUser): VoiceBoardView {
    return this.voice.board(this.viewerOf(user));
  }

  @Post(":channelId/join")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("VoiceJoined")
  @ApiOperation({
    summary: "Entrer dans la salle vocale d'un canal (audité)",
    description:
      "Le compte quitte toute autre participation (autre salle, autre onglet). Rend les présents : le poste qui " +
      "entre ouvre une liaison vers chacun d'eux. La place tient tant que l'onglet nommé par `tab` garde son flux " +
      "temps réel ouvert : sans ce flux pendant 15 s, le participant ressort.",
  })
  @ApiResponse({ status: 403, description: "Canal lu sans y participer." })
  @ApiResponse({ status: 404, description: "Canal inconnu, ou que ce compte ne voit pas." })
  @ApiResponse({ status: 409, description: "Salle pleine, ou canal fermé." })
  join(@Param("channelId") channelId: string, @Body() dto: VoiceJoinDto, @CurrentUser() user: AuthUser): VoiceJoined {
    return run(() => this.voice.join(this.viewerOf(user), channelId, dto.session, dto.tab));
  }

  @Post(":channelId/leave")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("VoiceRoomView")
  @ApiOperation({ summary: "Sortir d'une salle vocale (audité). Sans effet pour une session qui n'y est plus." })
  leave(@Param("channelId") channelId: string, @Body() dto: VoiceSessionDto, @CurrentUser() user: AuthUser): VoiceRoomView {
    return run(() => this.voice.leave({ username: user.username }, channelId, dto.session));
  }

  @Post(":channelId/mute")
  @HttpCode(200)
  @SkipAudit()
  @RequirePermission("comms:view")
  @ApiReturns("VoiceRoomView")
  @ApiOperation({ summary: "Dire aux autres participants qu'on a coupé ou rouvert son micro — 409 hors de la salle" })
  mute(@Param("channelId") channelId: string, @Body() dto: VoiceMuteDto, @CurrentUser() user: AuthUser): VoiceRoomView {
    return run(() => this.voice.mute({ username: user.username }, channelId, dto.session, dto.muted));
  }

  @Post(":channelId/signal")
  @HttpCode(200)
  @SkipAudit()
  @RequirePermission("comms:view")
  @ApiReturns("SignalApplied")
  @ApiOperation({
    summary: "Relayer un message de mise en relation WebRTC à un autre participant de la salle (transitoire, non journalisé)",
    description: "Une description (offre, réponse) ou un candidat réseau, poussé à la seule session visée. La voix, elle, ne passe pas par le serveur.",
  })
  @ApiResponse({ status: 409, description: "L'expéditeur ou le destinataire n'est pas (plus) dans la salle." })
  signal(@Param("channelId") channelId: string, @Body() dto: VoiceSignalDto, @CurrentUser() user: AuthUser): { applied: boolean } {
    run(() => this.voice.signal({ username: user.username }, channelId, dto));
    return { applied: true };
  }
}
