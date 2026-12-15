// ============================================================================
// IRIS — adaptateurs des salles vocales vers le reste de l'API
// ============================================================================

import type { CommsService } from "@/modules/domain/comms.service";
import type { UsersService } from "@/modules/iam/users.service";
import type { RealtimeService } from "@/modules/realtime/realtime.service";
import { parseIceServers, parseMaxPerRoom, type VoiceChannelInfo, type VoiceParticipant } from "@/modules/voice/domain/room";
import type {
  VoiceChannels,
  VoiceClock,
  VoiceConfig,
  VoiceDirectory,
  VoiceEvents,
  VoicePresence,
  VoiceSignalEvent,
} from "@/modules/voice/ports/voice.ports";

/** Les canaux tenus par le centre de communication. */
export class CommsVoiceChannels implements VoiceChannels {
  constructor(private readonly comms: Pick<CommsService, "findChannel" | "voiceRoomIds">) {}

  find(channelId: string): VoiceChannelInfo | undefined {
    const ch = this.comms.findChannel(channelId);
    return ch ? { id: ch.id, kind: ch.kind, members: ch.members, archived: ch.archived } : undefined;
  }

  voiceRoomIds(): string[] {
    return this.comms.voiceRoomIds();
  }
}

/** Initiales d'une identité, sans grade abrégé en tête : « Cdt. H. Alami » → HA. */
export function initialsOf(identite: string): string {
  const mots = identite.replace(/^[A-Za-zÀ-ÿ-]+\.\s*/, "").split(/\s+/).filter(Boolean);
  const lettres = mots.map((m) => m.replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "").join("");
  return (lettres || identite.replace(/[^\p{L}\p{N}]/gu, "") || "?").slice(0, 2).toUpperCase();
}

/**
 * Le nom tel que le centre de communication l'affiche dans un fil : le grade
 * devant « Nom Prénom ». Les initiales viennent de l'identité seule : le grade
 * n'en fait pas partie. Un compte absent du registre (jeton de
 * développement) garde son matricule.
 */
export class CommsDirectory implements VoiceDirectory {
  constructor(private readonly users: Pick<UsersService, "list">) {}

  identityOf(username: string): { name: string; initials: string } {
    const compte = this.users.list().find((u) => u.matricule === username);
    if (!compte) return { name: username, initials: initialsOf(username.replace(/[._-]+/g, " ")) };
    const identite = compte.prenom ? `${compte.nom} ${compte.prenom}` : compte.nom;
    return { name: compte.grade ? `${compte.grade} ${identite}` : identite, initials: initialsOf(identite) };
  }
}

/**
 * La liste d'une salle part à tous les postes (le centre montre qui est dans
 * chaque salle) ; un message de mise en relation ne part qu'au compte visé.
 */
export class RealtimeVoiceEvents implements VoiceEvents {
  constructor(private readonly realtime?: Pick<RealtimeService, "emit" | "emitTo">) {}

  roomChanged(channelId: string, participants: readonly VoiceParticipant[]): void {
    this.realtime?.emit({ kind: "voice", channelId, participants });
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
