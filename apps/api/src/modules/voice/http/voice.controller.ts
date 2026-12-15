// ============================================================================
// IRIS — adaptateur HTTP des salles vocales
//
// Tout se fait sous `comms:view`, comme écrire un message : entrer dans une
// salle et y parler, c'est participer au centre de communication, pas
// l'administrer. Créer, renommer ou supprimer une salle reste à
// l'administration des canaux (`comms_admin`), par les routes des canaux.
//
// Une salle RESTREINTE (liste de membres) n'admet que ses membres (403).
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
import { VoiceService, type VoiceBoardView, type VoiceJoined, type VoiceRoomView } from "@/modules/voice/application/voice.service";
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
  constructor(private readonly voice: VoiceService) {}

  @Get()
  @RequirePermission("comms:view")
  @ApiReturns("VoiceBoardView")
  @ApiOperation({ summary: "Les salles vocales de la station et qui est dans chacune, avec les serveurs STUN/TURN à utiliser" })
  board(): VoiceBoardView {
    return this.voice.board();
  }

  @Post(":channelId/join")
  @HttpCode(200)
  @RequirePermission("comms:view")
  @ApiReturns("VoiceJoined")
  @ApiOperation({
    summary: "Entrer dans une salle vocale (audité)",
    description:
      "Le compte quitte toute autre participation (autre salle, autre onglet). Rend les présents : le poste qui " +
      "entre ouvre une liaison vers chacun d'eux. La place tient tant que l'onglet nommé par `tab` garde son flux " +
      "temps réel ouvert : sans ce flux pendant 15 s, le participant ressort.",
  })
  @ApiResponse({ status: 403, description: "Salle réservée à ses membres." })
  @ApiResponse({ status: 404, description: "Salle vocale inconnue." })
  @ApiResponse({ status: 409, description: "Salle pleine ou archivée." })
  join(@Param("channelId") channelId: string, @Body() dto: VoiceJoinDto, @CurrentUser() user: AuthUser): VoiceJoined {
    return run(() => this.voice.join({ username: user.username }, channelId, dto.session, dto.tab));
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
