// ============================================================================
// IRIS — ce que le centre de communication garde : les messages, les canaux
// privés, les conversations directes et jusqu'où chacun a lu (ADR 0052)
//
// Un message supprimé par son auteur reste dans l'état : le superadministrateur
// le lit encore (réponse 78). Pour les autres il n'en reste que la trace.
// ============================================================================

import type { Audience } from "@/modules/comms/domain/channels";
import type { FlashMark } from "@/modules/comms/domain/flash";
import { CommsForbiddenError, CommsInputError, CommsNotFoundError, CommsStateError } from "@/modules/comms/domain/errors";

/** Un message porte au plus ce nombre de caractères. */
export const MESSAGE_MAX = 4000;
export const CHANNEL_NAME_MAX = 60;
/** Un canal privé convoque au plus ce nombre de comptes, invitations comprises. */
export const PRIVATE_MAX = 40;

/** La fiche d'une pièce jointe ; le fichier vit sur le disque de la station. */
export interface MessageAttachment {
  id: string;
  name: string;
  mime: string;
  bytes: number;
}

/** Ce qui s'est passé dans un canal privé : l'écran l'écrit dans la langue du lecteur. */
export type ChannelEventType = "created" | "joined" | "left" | "removed" | "renamed" | "handed" | "closed";

export interface Message {
  /** Strictement croissant sur toute la station. */
  id: number;
  at: string;
  /** Matricule de l'auteur ; absent d'une ligne écrite par IRIS. */
  author?: string;
  /** Son grade et son nom au moment où il écrit, et ses initiales. */
  who: string;
  initials: string;
  txt: string;
  attachment?: MessageAttachment;
  /** Partagé depuis un canal militaire : qui l'y avait écrit. */
  sharedFrom?: string;
  event?: ChannelEventType;
  /** Message Flash : à qui il s'adresse, et qui a accusé. */
  flash?: FlashMark;
  deletedAt?: string;
  seeded?: true;
}

export interface Invitation {
  matricule: string;
  by: string;
  at: string;
}

export interface PrivateChannel {
  id: string;
  name: string;
  /** Celui qui l'a ouvert, puis celui à qui il le laisse en partant. */
  owner: string;
  audience: Audience;
  members: string[];
  invited: Invitation[];
  at: string;
  closedAt?: string;
  seeded?: true;
}

export interface DirectChannel {
  id: string;
  pair: [string, string];
  at: string;
  seeded?: true;
}

/** Compte (en minuscules) → canal → dernier message reçu, ou lu. */
export type Marks = Record<string, Record<string, number>>;

export interface CommsState {
  lastId: number;
  messages: Record<string, Message[]>;
  privates: PrivateChannel[];
  directs: DirectChannel[];
  read: Marks;
  delivered: Marks;
}

export const emptyCommsState = (): CommsState => ({ lastId: 0, messages: {}, privates: [], directs: [], read: {}, delivered: {} });

export const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const has = (list: readonly string[], matricule: string) => list.some((m) => same(m, matricule));

/** L'état tel qu'il a été enregistré, complété s'il date d'avant un champ. */
export function restoreCommsState(raw: unknown): CommsState {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<CommsState>;
  const messages = s.messages && typeof s.messages === "object" ? s.messages : {};
  const lastId = Object.values(messages).flat().reduce((n, m) => Math.max(n, m.id), s.lastId ?? 0);
  return { ...emptyCommsState(), ...s, messages, lastId };
}

// --- messages ----------------------------------------------------------------

export type Draft = Omit<Message, "id">;

/** Range un message à la suite de son canal, sous un numéro jamais repris. */
export function append(state: CommsState, channelId: string, draft: Draft): { state: CommsState; message: Message } {
  const message: Message = { id: state.lastId + 1, ...draft };
  return { state: { ...state, lastId: message.id, messages: { ...state.messages, [channelId]: [...(state.messages[channelId] ?? []), message] } }, message };
}

/** Un texte prêt à partir : ni vide sans pièce jointe, ni trop long. */
export function readText(txt: unknown, withAttachment: boolean): string {
  const text = typeof txt === "string" ? txt.trim() : "";
  if (!text && !withAttachment) throw new CommsInputError("Écrivez un message, ou joignez un fichier.");
  if (text.length > MESSAGE_MAX) throw new CommsInputError(`Un message compte ${MESSAGE_MAX} caractères au plus.`);
  return text;
}

export function findMessage(state: CommsState, channelId: string, messageId: number): Message {
  const m = state.messages[channelId]?.find((x) => x.id === messageId);
  if (!m) throw new CommsNotFoundError("Message introuvable.");
  return m;
}

/** L'auteur supprime ce qu'il a écrit ; le message reste dans l'état, marqué. */
export function erase(state: CommsState, channelId: string, messageId: number, by: string, at: string): CommsState {
  const m = findMessage(state, channelId, messageId);
  if (!m.author || m.event || !same(m.author, by)) throw new CommsForbiddenError("On ne supprime que ses propres messages.");
  if (m.deletedAt) throw new CommsStateError("Ce message est déjà supprimé.");
  return { ...state, messages: { ...state.messages, [channelId]: state.messages[channelId].map((x) => (x.id === messageId ? { ...x, deletedAt: at } : x)) } };
}

/** Avance le repère d'un compte dans un canal ; rend le même état s'il n'avance pas. */
export function mark(marks: Marks, matricule: string, channelId: string, upToId: number): Marks {
  const me = matricule.toLowerCase();
  if ((marks[me]?.[channelId] ?? 0) >= upToId) return marks;
  return { ...marks, [me]: { ...marks[me], [channelId]: upToId } };
}

/** Combien de messages des autres ce compte n'a pas lus. */
export function unreadOf(state: CommsState, matricule: string, channelId: string): number {
  const upTo = state.read[matricule.toLowerCase()]?.[channelId] ?? 0;
  return (state.messages[channelId] ?? []).filter((m) => m.id > upTo && !m.deletedAt && !m.event && !(m.author && same(m.author, matricule))).length;
}

// --- conversations directes ---------------------------------------------------

export function directId(a: string, b: string): string {
  return `dm-${[a, b].map((m) => m.toLowerCase()).sort().join("_")}`;
}

/** La conversation de deux comptes, ouverte au premier contact. */
export function openDirect(state: CommsState, a: string, b: string, at: string): { state: CommsState; direct: DirectChannel; created: boolean } {
  if (!a || !b || same(a, b)) throw new CommsInputError("Une conversation directe se tient à deux.");
  const id = directId(a, b);
  const known = state.directs.find((d) => d.id === id);
  if (known) return { state, direct: known, created: false };
  const direct: DirectChannel = { id, pair: [a, b], at };
  return { state: { ...state, directs: [...state.directs, direct] }, direct, created: true };
}

// --- canaux privés -------------------------------------------------------------

export function readName(raw: unknown): string {
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!name) throw new CommsInputError("Donnez un nom au canal.");
  if (name.length > CHANNEL_NAME_MAX) throw new CommsInputError(`Le nom d'un canal compte ${CHANNEL_NAME_MAX} caractères au plus.`);
  return name;
}

export function requirePrivate(state: CommsState, id: string): PrivateChannel {
  const c = state.privates.find((p) => p.id === id);
  if (!c) throw new CommsNotFoundError("Canal introuvable.");
  return c;
}

const swap = (state: CommsState, c: PrivateChannel): CommsState => ({ ...state, privates: state.privates.map((p) => (p.id === c.id ? c : p)) });

function assertOwner(c: PrivateChannel, by: string): void {
  if (!same(c.owner, by)) throw new CommsForbiddenError("Seul celui qui tient le canal peut faire ce geste.");
}

function assertOpen(c: PrivateChannel): void {
  if (c.closedAt) throw new CommsStateError("Ce canal est fermé.");
}

/** Les comptes à inviter : ni l'auteur, ni ceux qui y sont déjà, une fois chacun. */
function newcomers(c: Pick<PrivateChannel, "members" | "invited">, matricules: readonly string[]): string[] {
  const seen = new Set<string>();
  const fresh = matricules.filter((m) => {
    const key = m.toLowerCase();
    if (!key || seen.has(key) || has(c.members, m) || c.invited.some((i) => same(i.matricule, m))) return false;
    seen.add(key);
    return true;
  });
  if (c.members.length + c.invited.length + fresh.length > PRIVATE_MAX) throw new CommsInputError(`Un canal privé réunit ${PRIVATE_MAX} comptes au plus.`);
  return fresh;
}

export function createPrivate(
  state: CommsState,
  input: { id: string; name: string; owner: string; audience: Audience; invite: readonly string[]; at: string },
): { state: CommsState; channel: PrivateChannel } {
  const bare = { members: [input.owner], invited: [] };
  const invited = newcomers(bare, input.invite).map((matricule) => ({ matricule, by: input.owner, at: input.at }));
  if (invited.length === 0) throw new CommsInputError("Invitez au moins une personne.");
  const channel: PrivateChannel = { id: input.id, name: readName(input.name), owner: input.owner, audience: input.audience, members: bare.members, invited, at: input.at };
  return { state: { ...state, privates: [...state.privates, channel] }, channel };
}

export function invite(state: CommsState, id: string, by: string, matricules: readonly string[], at: string): { state: CommsState; channel: PrivateChannel; invited: string[] } {
  const c = requirePrivate(state, id);
  assertOwner(c, by);
  assertOpen(c);
  const fresh = newcomers(c, matricules);
  const channel = { ...c, invited: [...c.invited, ...fresh.map((matricule) => ({ matricule, by, at }))] };
  return { state: swap(state, channel), channel, invited: fresh };
}

/** L'invité accepte et entre, ou décline : dans les deux cas l'invitation est rendue. */
export function answerInvitation(state: CommsState, id: string, matricule: string, accept: boolean): { state: CommsState; channel: PrivateChannel } {
  const c = requirePrivate(state, id);
  if (!c.invited.some((i) => same(i.matricule, matricule))) throw new CommsNotFoundError("Cette invitation n'est plus ouverte.");
  if (accept) assertOpen(c);
  const channel = { ...c, invited: c.invited.filter((i) => !same(i.matricule, matricule)), members: accept ? [...c.members, matricule] : c.members };
  return { state: swap(state, channel), channel };
}

/** Partir. Celui qui tient le canal le laisse au plus ancien membre ; le dernier parti le ferme. */
export function leave(state: CommsState, id: string, matricule: string, at: string): { state: CommsState; channel: PrivateChannel; handedTo?: string } {
  const c = requirePrivate(state, id);
  if (!has(c.members, matricule)) throw new CommsNotFoundError("Canal introuvable.");
  const members = c.members.filter((m) => !same(m, matricule));
  const heir = same(c.owner, matricule) ? members[0] : undefined;
  const channel: PrivateChannel = {
    ...c, members, ...(heir ? { owner: heir } : {}),
    // Plus personne dedans : les invitations en attente n'ouvriraient sur rien.
    ...(members.length === 0 ? { closedAt: c.closedAt ?? at, invited: [] } : {}),
  };
  return { state: swap(state, channel), channel, ...(heir ? { handedTo: heir } : {}) };
}

/** Celui qui tient le canal en retire un membre, ou reprend une invitation. */
export function remove(state: CommsState, id: string, by: string, matricule: string): { state: CommsState; channel: PrivateChannel; wasMember: boolean } {
  const c = requirePrivate(state, id);
  assertOwner(c, by);
  if (same(by, matricule)) throw new CommsInputError("Pour partir, quittez le canal.");
  const wasMember = has(c.members, matricule);
  if (!wasMember && !c.invited.some((i) => same(i.matricule, matricule))) throw new CommsNotFoundError("Ce compte n'est pas dans le canal.");
  const channel = { ...c, members: c.members.filter((m) => !same(m, matricule)), invited: c.invited.filter((i) => !same(i.matricule, matricule)) };
  return { state: swap(state, channel), channel, wasMember };
}

export function rename(state: CommsState, id: string, by: string, name: string): { state: CommsState; channel: PrivateChannel } {
  const c = requirePrivate(state, id);
  assertOwner(c, by);
  assertOpen(c);
  const channel = { ...c, name: readName(name) };
  return { state: swap(state, channel), channel };
}

/** Fermer : l'échange reste lisible de ses membres, plus personne n'y écrit. */
export function close(state: CommsState, id: string, by: string, at: string): { state: CommsState; channel: PrivateChannel } {
  const c = requirePrivate(state, id);
  assertOwner(c, by);
  assertOpen(c);
  const channel = { ...c, closedAt: at, invited: [] };
  return { state: swap(state, channel), channel };
}

/** Un incident supprimé emporte ses canaux. */
export function dropIncident(state: CommsState, incidentId: string): CommsState {
  const prefix = `i-${incidentId.toLowerCase()}-`;
  return { ...state, messages: Object.fromEntries(Object.entries(state.messages).filter(([id]) => !id.startsWith(prefix))) };
}
