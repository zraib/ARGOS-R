// ============================================================================
// IRIS — adaptateurs des salles vocales vers le reste de l'API
// ============================================================================

import type { CommsService } from "@/modules/comms/application/comms.service";
import type { AccountsDirectory } from "@/modules/comms/infrastructure/seats";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { parseIceServers, parseMaxPerRoom, type VoiceParticipant } from "@/modules/voice/domain/room";
import type {
  VoiceClock,
  VoiceConfig,
  VoiceDirectory,
  VoiceEvents,
  VoicePresence,
  VoiceSignalEvent,
} from "@/modules/voice/ports/voice.ports";

/** Nom et initiales d'un compte, tels que le centre de communication les écrit dans un fil. */
export class CommsVoiceDirectory implements VoiceDirectory {
  constructor(private readonly accounts: Pick<AccountsDirectory, "signatureOf" | "initialsOf">) {}

  identityOf(username: string): { name: string; initials: string } {
    return { name: this.accounts.signatureOf(username), initials: this.accounts.initialsOf(username) };
  }
}

/** La liste d'une salle part à ceux qui lisent son canal ; un message de mise en relation, au seul compte visé. */
export class RealtimeVoiceEvents implements VoiceEvents {
  constructor(
    private readonly comms: Pick<CommsService, "readers">,
    private readonly realtime?: Pick<RealtimeService, "emitTo">,
  ) {}

  roomChanged(channelId: string, participants: readonly VoiceParticipant[]): void {
    this.realtime?.emitTo(this.comms.readers(channelId), { kind: "voice", channelId, participants });
  }

  signal(toMatricule: string, event: VoiceSignalEvent): void {
    this.realtime?.emitTo([toMatricule], { kind: "voiceSignal", ...event });
  }
}

/** La liaison de chaque onglet, tenue par le flux temps réel. */
export class RealtimeVoicePresence implements VoicePresence {
  constructor(private readonly realtime?: Pick<RealtimeService, "isTabOpen" | "onTabClosed">) {}

  isTabOpen(tab: string): boolean {
    return this.realtime?.isTabOpen(tab) ?? false;
  }

  onTabClosed(listener: (tab: string) => void): void {
    this.realtime?.onTabClosed(listener);
  }
}

export class SystemVoiceClock implements VoiceClock {
  now(): Date {
    return new Date();
  }

  after(ms: number, fn: () => void): () => void {
    const t = setTimeout(fn, ms);
    // Un sursis en cours ne retient pas le processus (arrêt, fin des tests).
    t.unref?.();
    return () => clearTimeout(t);
  }
}

/**
 * Réglages lus dans l'environnement : `VOICE_ICE_SERVERS` (serveurs STUN/TURN,
 * vide sur un réseau local) et `VOICE_MAX_PER_ROOM` (8 par défaut, 2 à 16).
 * Une valeur illisible est signalée et remplacée par le défaut.
 */
export function voiceConfigFromEnv(env: NodeJS.ProcessEnv, warn: (message: string) => void): VoiceConfig {
  const ice = parseIceServers(env.VOICE_ICE_SERVERS);
  if (ice.invalid) warn("VOICE_ICE_SERVERS illisible : aucun serveur STUN/TURN retenu, les postes se joignent sur le réseau local.");
  const max = parseMaxPerRoom(env.VOICE_MAX_PER_ROOM);
  if (max.invalid) warn(`VOICE_MAX_PER_ROOM illisible : ${max.max} participants par salle.`);
  return { iceServers: ice.servers, maxPerRoom: max.max };
}
