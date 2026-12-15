// ============================================================================
// IRIS — salles vocales : qui est dans quelle salle, et ce qui peut y circuler
//
// La voix ne passe PAS par le serveur. Chaque poste parle directement aux
// autres participants de la salle (WebRTC, en maillage : un lien par paire),
// et le serveur ne fait que trois choses :
//   1. tenir la liste des participants de chaque salle (qui est là, micro
//      coupé ou non) — c'est la présence de la salle, vue de tous ;
//   2. relayer les messages de mise en relation (offre, réponse, candidats
//      réseau) entre deux participants d'une même salle, et entre eux seuls ;
//   3. retirer de la salle un compte dont la liaison temps réel est tombée.
//
// Ce fichier est le domaine pur : des fonctions qui prennent l'état des salles
// et rendent le suivant, sans horloge, sans réseau, sans NestJS.
//
// UNE SESSION PAR ONGLET. Un compte n'est que dans une salle à la fois, et
// d'un seul onglet : rejoindre ailleurs, ou depuis un autre onglet, remplace
// la participation précédente. La session est un identifiant tiré au sort par
// le poste à chaque connexion ; c'est elle qui distingue « mon onglet » de
// « mon autre onglet », et un message de mise en relation est adressé à une
// session, pas seulement à un compte.
// ============================================================================

/** Bornes de la salle et des messages relayés. */
export const VOICE_LIMITS = {
  /** Participants par salle, par défaut : en maillage, chacun envoie sa voix à tous les autres. */
  maxPerRoom: 8,
  /** Bornes admises pour `VOICE_MAX_PER_ROOM`. */
  minPerRoomSetting: 2,
  maxPerRoomSetting: 16,
  /** Une description de session (SDP) tient en quelques kilo-octets ; au-delà, ce n'en est pas une. */
  sdp: 20_000,
  /** Un candidat réseau tient sur une ligne. */
  candidate: 2_000,
  /** Identifiant de session : 8 à 64 caractères sûrs. */
  sessionMin: 8,
  sessionMax: 64,
  /** Délai laissé à une liaison temps réel tombée pour revenir avant que le compte quitte sa salle. */
  graceMs: 15_000,
} as const;

/** Un participant d'une salle vocale. */
export interface VoiceParticipant {
  /** Matricule du compte. */
  matricule: string;
  /** Nom affiché (grade et nom). */
  name: string;
  /** Initiales du nom, sans le grade (« Cdt. Alami Hassan » → AH). */
  initials: string;
  /** L'onglet qui participe. */
  session: string;
  /** Micro coupé, déclaré par le participant. */
  muted: boolean;
  /** ISO 8601, heure du serveur. */
  joinedAt: string;
}

/** Les participants de chaque salle, par identifiant de canal. Une salle vide n'a pas d'entrée. */
export type VoiceRooms = Readonly<Record<string, readonly VoiceParticipant[]>>;

/** Ce que le centre de communication dit d'un canal : sa nature et qui peut y entrer. */
export interface VoiceChannelInfo {
  id: string;
  kind: "text" | "voice";
  /** Absent : canal ouvert à tous. Présent : seuls ces matricules y entrent. */
  members?: readonly string[];
  archived?: boolean;
}

/** Une description de session WebRTC, relayée telle quelle. */
export interface SessionDescription {
  type: "offer" | "answer";
  sdp: string;
}

/** Un candidat réseau WebRTC, relayé tel quel. */
export interface IceCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

/** Ce qu'un message de mise en relation transporte : une description OU un candidat. */
export interface SignalPayload {
  description?: SessionDescription;
  candidate?: IceCandidate;
}

/** Une demande mal formée (400). */
export class VoiceValidationError extends Error {}
/** Une salle inconnue, ou un canal qui n'est pas une salle vocale (404). */
export class VoiceNotFoundError extends Error {}
/** Une salle restreinte dont le compte n'est pas membre (403). */
export class VoiceForbiddenError extends Error {}
/** Une salle pleine, archivée, ou un geste d'un compte qui n'y est pas (409). */
export class VoiceStateError extends Error {}

const SESSION_RE = /^[A-Za-z0-9_-]+$/;

/** Identifiant de session lu et vérifié. */
export function readSession(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (s.length < VOICE_LIMITS.sessionMin || s.length > VOICE_LIMITS.sessionMax || !SESSION_RE.test(s)) {
    throw new VoiceValidationError("Identifiant de session illisible.");
  }
  return s;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Le compte peut-il entrer dans ce canal ? Rend la salle ou lève l'erreur qui
 * dit pourquoi non : inconnue ou pas vocale (404), archivée (409), restreinte
 * et le compte n'en est pas (403).
 */
export function assertJoinable(channel: VoiceChannelInfo | undefined, matricule: string): VoiceChannelInfo {
  if (!channel || channel.kind !== "voice") throw new VoiceNotFoundError("Salle vocale inconnue.");
  if (channel.archived) throw new VoiceStateError("Cette salle vocale est archivée.");
  if (channel.members && !channel.members.some((m) => same(m, matricule))) {
    throw new VoiceForbiddenError("Cette salle vocale est réservée à ses membres.");
  }
  return channel;
}

/** Les salles sans les entrées vides. */
function compact(rooms: Record<string, readonly VoiceParticipant[]>): VoiceRooms {
  return Object.fromEntries(Object.entries(rooms).filter(([, list]) => list.length > 0));
}

/** Le participant de cette session dans cette salle, s'il y est. */
export function participantOf(rooms: VoiceRooms, channelId: string, matricule: string, session: string): VoiceParticipant | undefined {
  return (rooms[channelId] ?? []).find((p) => same(p.matricule, matricule) && p.session === session);
}

/**
 * Retire un compte de toutes les salles, quelle que soit la session. Rend les
 * salles touchées.
 */
export function leaveEverywhere(rooms: VoiceRooms, matricule: string): { rooms: VoiceRooms; changed: string[] } {
  const changed: string[] = [];
  const next: Record<string, readonly VoiceParticipant[]> = {};
  for (const [id, list] of Object.entries(rooms)) {
    const kept = list.filter((p) => !same(p.matricule, matricule));
    if (kept.length !== list.length) changed.push(id);
    next[id] = kept;
  }
  return { rooms: compact(next), changed };
}

/**
 * Fait entrer un compte (une session) dans une salle.
 *
 * Le compte quitte d'abord toute autre participation — autre salle, ou même
 * salle depuis un autre onglet. Rejoindre de nouveau avec la MÊME session ne
 * change rien (une requête répétée n'est pas une nouvelle arrivée). Une salle
 * pleine refuse (409) sans rien toucher.
 */
export function joinRoom(
  rooms: VoiceRooms,
  channelId: string,
  who: { matricule: string; name: string; initials: string; session: string },
  at: string,
  maxPerRoom: number,
): { rooms: VoiceRooms; changed: string[] } {
  if (participantOf(rooms, channelId, who.matricule, who.session)) return { rooms, changed: [] };
  const { rooms: sans, changed } = leaveEverywhere(rooms, who.matricule);
  const present = sans[channelId] ?? [];
  if (present.length >= maxPerRoom) {
    throw new VoiceStateError(`La salle est pleine : ${maxPerRoom} participants au plus.`);
  }
  const entry: VoiceParticipant = { matricule: who.matricule, name: who.name, initials: who.initials, session: who.session, muted: false, joinedAt: at };
  return {
    rooms: { ...sans, [channelId]: [...present, entry] },
    changed: changed.includes(channelId) ? changed : [...changed, channelId],
  };
}

/**
 * Fait sortir une session d'une salle. Sans effet si elle n'y est pas — un
 * onglet remplacé par un autre ne doit pas faire sortir son remplaçant.
 */
export function leaveRoom(rooms: VoiceRooms, channelId: string, matricule: string, session: string): { rooms: VoiceRooms; changed: boolean } {
  const list = rooms[channelId] ?? [];
  const kept = list.filter((p) => !(same(p.matricule, matricule) && p.session === session));
  if (kept.length === list.length) return { rooms, changed: false };
  return { rooms: compact({ ...rooms, [channelId]: kept }), changed: true };
}

/** Micro coupé ou rouvert, déclaré par le participant lui-même. 409 s'il n'est pas dans la salle. */
export function setMuted(
  rooms: VoiceRooms,
  channelId: string,
  matricule: string,
  session: string,
  muted: boolean,
): { rooms: VoiceRooms; changed: boolean } {
  const me = participantOf(rooms, channelId, matricule, session);
  if (!me) throw new VoiceStateError("Vous n'êtes pas dans cette salle vocale.");
  if (me.muted === muted) return { rooms, changed: false };
  const list = (rooms[channelId] ?? []).map((p) => (p === me ? { ...p, muted } : p));
  return { rooms: { ...rooms, [channelId]: list }, changed: true };
}

/** Retire les salles dont le canal n'existe plus ou n'est plus une salle vocale. */
export function pruneRooms(rooms: VoiceRooms, isVoiceRoom: (channelId: string) => boolean): { rooms: VoiceRooms; dropped: string[] } {
  const dropped = Object.keys(rooms).filter((id) => !isVoiceRoom(id));
  if (dropped.length === 0) return { rooms, dropped };
  return { rooms: Object.fromEntries(Object.entries(rooms).filter(([id]) => !dropped.includes(id))), dropped };
}

/**
 * Un message de mise en relation n'est relayé qu'entre deux sessions
 * PRÉSENTES dans la même salle, et jamais à soi-même. L'expéditeur absent ou
 * le destinataire parti : 409 (la salle a changé entre-temps, le poste le
 * saura par la liste des participants).
 */
export function assertSignalRoute(
  rooms: VoiceRooms,
  channelId: string,
  from: { matricule: string; session: string },
  to: { matricule: string; session: string },
): { from: VoiceParticipant; to: VoiceParticipant } {
  if (same(from.matricule, to.matricule)) throw new VoiceValidationError("Un participant ne se met pas en relation avec lui-même.");
  const sender = participantOf(rooms, channelId, from.matricule, from.session);
  if (!sender) throw new VoiceStateError("Vous n'êtes pas dans cette salle vocale.");
  const target = participantOf(rooms, channelId, to.matricule, to.session);
  if (!target) throw new VoiceStateError("Ce participant n'est plus dans la salle.");
  return { from: sender, to: target };
}

/**
 * Le contenu d'un message de mise en relation, vérifié : exactement une
 * description (offre ou réponse) ou un candidat, de taille plausible. Le
 * serveur ne l'interprète pas au-delà : il le relaie.
 */
export function readSignal(input: { description?: unknown; candidate?: unknown }): SignalPayload {
  const hasDesc = input.description !== undefined && input.description !== null;
  const hasCand = input.candidate !== undefined && input.candidate !== null;
  if (hasDesc === hasCand) throw new VoiceValidationError("Un message porte une description ou un candidat, l'un des deux.");
  if (hasDesc) {
    const d = input.description as { type?: unknown; sdp?: unknown };
    if (d.type !== "offer" && d.type !== "answer") throw new VoiceValidationError("Description : offre ou réponse.");
    if (typeof d.sdp !== "string" || d.sdp.length === 0 || d.sdp.length > VOICE_LIMITS.sdp) {
      throw new VoiceValidationError("Description de session illisible.");
    }
    return { description: { type: d.type, sdp: d.sdp } };
  }
  const c = input.candidate as { candidate?: unknown; sdpMid?: unknown; sdpMLineIndex?: unknown };
  if (typeof c.candidate !== "string" || c.candidate.length > VOICE_LIMITS.candidate) {
    throw new VoiceValidationError("Candidat réseau illisible.");
  }
  const mid = c.sdpMid === undefined || c.sdpMid === null ? null : c.sdpMid;
  if (mid !== null && (typeof mid !== "string" || mid.length > 64)) throw new VoiceValidationError("Candidat réseau illisible.");
  const line = c.sdpMLineIndex === undefined || c.sdpMLineIndex === null ? null : c.sdpMLineIndex;
  if (line !== null && (typeof line !== "number" || !Number.isInteger(line) || line < 0 || line > 64)) {
    throw new VoiceValidationError("Candidat réseau illisible.");
  }
  return { candidate: { candidate: c.candidate, sdpMid: mid as string | null, sdpMLineIndex: line as number | null } };
}

/** Un serveur d'aide à la traversée du réseau (STUN/TURN), tel que le navigateur l'attend. */
export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const ICE_URL_RE = /^(stun|stuns|turn|turns):[^\s]+$/i;

/**
 * Lit `VOICE_ICE_SERVERS` : une liste JSON de serveurs (`[{"urls":"turn:…",
 * "username":"…","credential":"…"}]`) ou des adresses séparées par des
 * virgules (`stun:stun.station.local:3478`). Vide ou absent : aucun — les
 * postes d'un même réseau local se joignent directement. Illisible : aucun,
 * et l'appelant le signale.
 */
export function parseIceServers(raw: string | undefined): { servers: IceServer[]; invalid: boolean } {
  const text = (raw ?? "").trim();
  if (!text) return { servers: [], invalid: false };
  const valid = (u: unknown) => typeof u === "string" && ICE_URL_RE.test(u);
  if (text.startsWith("[")) {
    try {
      const list = JSON.parse(text) as unknown;
      if (!Array.isArray(list)) return { servers: [], invalid: true };
      const servers: IceServer[] = [];
      for (const item of list) {
        const s = item as { urls?: unknown; username?: unknown; credential?: unknown };
        const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
        if (urls.length === 0 || !urls.every(valid)) return { servers: [], invalid: true };
        servers.push({
          urls: Array.isArray(s.urls) ? (s.urls as string[]) : (s.urls as string),
          ...(typeof s.username === "string" ? { username: s.username } : {}),
          ...(typeof s.credential === "string" ? { credential: s.credential } : {}),
        });
      }
      return { servers, invalid: false };
    } catch {
      return { servers: [], invalid: true };
    }
  }
  const urls = text.split(",").map((u) => u.trim()).filter(Boolean);
  if (!urls.every(valid)) return { servers: [], invalid: true };
  return { servers: urls.map((urls) => ({ urls })), invalid: false };
}

/** Lit `VOICE_MAX_PER_ROOM` : un entier dans les bornes, sinon la valeur par défaut. */
export function parseMaxPerRoom(raw: string | undefined): { max: number; invalid: boolean } {
  const text = (raw ?? "").trim();
  if (!text) return { max: VOICE_LIMITS.maxPerRoom, invalid: false };
  const n = Number(text);
  if (!Number.isInteger(n) || n < VOICE_LIMITS.minPerRoomSetting || n > VOICE_LIMITS.maxPerRoomSetting) {
    return { max: VOICE_LIMITS.maxPerRoom, invalid: true };
  }
  return { max: n, invalid: false };
}
