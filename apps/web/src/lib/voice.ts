// ============================================================================
// lib/voice.ts — salles vocales (ADR 0029) : formes servies et règles pures
//
// La voix passe directement d'un poste à l'autre (WebRTC). Le serveur tient
// qui est dans quelle salle et relaie les messages de mise en relation ; ce
// fichier ne contient que ce qui se teste sans navigateur : identifiants,
// comparaison de listes de participants, lecture des erreurs du micro, niveau
// sonore. La liaison elle-même est dans `lib/voice-call.ts`.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

export type VoiceBoardView = components["schemas"]["VoiceBoardView"];
export type VoiceJoined = components["schemas"]["VoiceJoined"];
export type VoiceRoomView = components["schemas"]["VoiceRoomView"];
export type VoiceParticipant = VoiceRoomView["participants"][number];
export type IceServerConfig = VoiceBoardView["iceServers"][number];

/** Les participants de chaque salle, par identifiant de canal. */
export type VoiceRooms = Record<string, VoiceParticipant[]>;

/** Un message de mise en relation reçu par le flux temps réel. */
export interface VoiceSignalEvent {
  channelId: string;
  from: { matricule: string; session: string; name: string };
  toSession: string;
  description?: { type: "offer" | "answer"; sdp: string };
  candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
}

/** Pourquoi on n'est pas (ou plus) dans la salle. */
export type VoiceProblem =
  /** La page n'est pas servie en HTTPS (ni sur cette machine) : le navigateur refuse le micro. */
  | "insecure"
  /** Le navigateur ne sait pas faire de voix. */
  | "unsupported"
  /** L'accès au micro a été refusé. */
  | "mic_denied"
  /** Aucun micro branché. */
  | "mic_missing"
  /** Le micro est pris par une autre application. */
  | "mic_busy"
  /** Salle réservée à ses membres. */
  | "forbidden"
  /** Salle disparue. */
  | "missing"
  /** Salle pleine. */
  | "full"
  /** Rejoint depuis un autre onglet ou une autre salle : cet onglet s'est retiré. */
  | "elsewhere"
  /** La liaison temps réel est tombée trop longtemps : le serveur a fait sortir le poste. */
  | "dropped"
  /** Le serveur ne répond pas. */
  | "network";

/** Identifiant tiré au sort (session dans une salle, onglet) : 16 caractères sûrs dans une URL. */
export function newSession(random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  return Array.from(random(new Uint8Array(16)), (n) => alphabet[n % 64]).join("");
}

/** Clé d'un participant : un compte ET un onglet. */
export function peerKey(p: { matricule: string; session: string }): string {
  return `${p.matricule.toLowerCase()}|${p.session}`;
}

/** Les salles tirées de la lecture du serveur (les salles vides n'ont pas d'entrée). */
export function roomsFromBoard(board: Pick<VoiceBoardView, "rooms">): VoiceRooms {
  const out: VoiceRooms = {};
  for (const r of board.rooms) if (r.participants.length > 0) out[r.channelId] = r.participants;
  return out;
}

/** Les salles après un événement `voice` (liste complète d'une salle). */
export function withRoom(rooms: VoiceRooms, channelId: string, participants: VoiceParticipant[]): VoiceRooms {
  const { [channelId]: _avant, ...reste } = rooms;
  return participants.length > 0 ? { ...reste, [channelId]: participants } : reste;
}

/** La salle où se trouve ce compte (n'importe quel onglet), s'il est dans l'une. */
export function roomOf(rooms: VoiceRooms, matricule: string | undefined): string | undefined {
  if (!matricule) return undefined;
  const m = matricule.toLowerCase();
  return Object.keys(rooms).find((id) => rooms[id].some((p) => p.matricule.toLowerCase() === m));
}

/**
 * Ce que devient ma participation quand la liste de ma salle change : toujours
 * là, remplacée (mon compte y est sous une autre session : autre onglet), ou
 * sortie (le serveur m'a retiré).
 */
export function myStanding(participants: VoiceParticipant[], me: { matricule: string; session: string }): "present" | "elsewhere" | "dropped" {
  const m = me.matricule.toLowerCase();
  if (participants.some((p) => p.matricule.toLowerCase() === m && p.session === me.session)) return "present";
  return participants.some((p) => p.matricule.toLowerCase() === m) ? "elsewhere" : "dropped";
}

/** Les participants partis (ou remplacés par un autre onglet) entre deux listes — leurs liaisons sont à fermer. */
export function goneKeys(before: readonly string[], after: VoiceParticipant[]): string[] {
  const now = new Set(after.map(peerKey));
  return before.filter((k) => !now.has(k));
}

/** Le navigateur peut-il prendre le micro ici ? */
export function micSupport(env: { isSecureContext?: boolean; hasGetUserMedia: boolean; hasPeerConnection: boolean }): "ok" | "insecure" | "unsupported" {
  if (env.isSecureContext === false) return "insecure";
  if (!env.hasGetUserMedia || !env.hasPeerConnection) return "unsupported";
  return "ok";
}

/** Le motif d'un refus de `getUserMedia`, par le nom de l'erreur que le navigateur lève. */
export function micProblem(error: unknown): VoiceProblem {
  const name = (error as { name?: unknown } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "mic_denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "mic_missing";
  if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") return "mic_busy";
  return "unsupported";
}

/** Le motif d'un refus du serveur, par son statut HTTP. */
export function serverProblem(status: number | undefined): VoiceProblem {
  if (status === 403) return "forbidden";
  if (status === 404) return "missing";
  if (status === 409) return "full";
  return "network";
}

/**
 * Niveau sonore d'un échantillon temporel (octets centrés sur 128, tels que
 * `AnalyserNode.getByteTimeDomainData` les rend) : moyenne quadratique, de 0 à 1.
 */
export function levelOf(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = (samples[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

/** Seuil au-dessus duquel on considère qu'un participant parle. */
export const SPEAKING_LEVEL = 0.04;
/** Temps pendant lequel l'anneau reste allumé après la dernière syllabe, pour qu'il ne clignote pas. */
export const SPEAKING_HOLD_MS = 400;

/** Parle-t-il, compte tenu de son dernier instant au-dessus du seuil ? */
export function speakingNow(level: number, lastLoudAt: number, now: number): { speaking: boolean; lastLoudAt: number } {
  if (level >= SPEAKING_LEVEL) return { speaking: true, lastLoudAt: now };
  return { speaking: now - lastLoudAt < SPEAKING_HOLD_MS, lastLoudAt };
}
