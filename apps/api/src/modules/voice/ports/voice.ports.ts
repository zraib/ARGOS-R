// ============================================================================
// IRIS — ports des salles vocales : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { IceServer, SignalPayload, VoiceChannelInfo, VoiceParticipant } from "@/modules/voice/domain/room";

/** Les canaux du centre de communication : une salle vocale en est un. */
export interface VoiceChannels {
  find(channelId: string): VoiceChannelInfo | undefined;
  /** Les identifiants des salles vocales de la station, dans l'ordre du centre. */
  voiceRoomIds(): string[];
}
export const VOICE_CHANNELS = Symbol("VOICE_CHANNELS");

/** Nom affiché d'un compte (grade et nom) et ses initiales, tels que le centre de communication les écrit. */
export interface VoiceDirectory {
  identityOf(username: string): { name: string; initials: string };
}
export const VOICE_DIRECTORY = Symbol("VOICE_DIRECTORY");

/** Un message de mise en relation, tel qu'il part vers son destinataire. */
export interface VoiceSignalEvent extends SignalPayload {
  channelId: string;
  from: { matricule: string; session: string; name: string };
  /** La session destinataire : les autres onglets du même compte l'ignorent. */
  toSession: string;
}

/** Prévient les postes : la liste d'une salle a changé ; un message est arrivé pour un participant. */
export interface VoiceEvents {
  roomChanged(channelId: string, participants: readonly VoiceParticipant[]): void;
  signal(toMatricule: string, event: VoiceSignalEvent): void;
}
export const VOICE_EVENTS = Symbol("VOICE_EVENTS");

/**
 * La liaison temps réel de chaque onglet. Une place dans une salle tient tant
 * que l'onglet qui l'a prise garde sa liaison ouverte.
 */
export interface VoicePresence {
  isTabOpen(tab: string): boolean;
  /** Appelle `listener` quand la DERNIÈRE liaison d'un onglet se ferme. */
  onTabClosed(listener: (tab: string) => void): void;
}
export const VOICE_PRESENCE = Symbol("VOICE_PRESENCE");

/** L'heure du serveur, et un minuteur annulable. */
export interface VoiceClock {
  now(): Date;
  after(ms: number, fn: () => void): () => void;
}
export const VOICE_CLOCK = Symbol("VOICE_CLOCK");

/** Réglages de la station : serveurs d'aide à la traversée du réseau, taille des salles. */
export interface VoiceConfig {
  iceServers: IceServer[];
  maxPerRoom: number;
}
export const VOICE_CONFIG = Symbol("VOICE_CONFIG");
