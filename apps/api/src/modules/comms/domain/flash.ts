// ============================================================================
// IRIS — le message Flash : il s'accuse (réponse 55, ADR 0053)
//
// Tous les messages se valent (réponse 79) : un Flash n'est pas un niveau
// d'urgence, c'est un message dont l'auteur doit savoir QUI l'a reçu. Il se fige
// à l'envoi sur ceux qui sont dans le canal ; chacun accuse, une fois. Celui qui
// rejoint le canal ensuite le lit sans rien devoir.
// ============================================================================

import { findMessage, same, type CommsState, type Message } from "@/modules/comms/domain/conversations";
import { CommsInputError, CommsNotFoundError, CommsStateError } from "@/modules/comms/domain/errors";

/** Un Flash se lit d'un coup d'œil. */
export const FLASH_MAX = 500;

export interface FlashMark {
  /** Matricules de ceux qui doivent accuser. */
  to: string[];
  /** Matricule (en minuscules) → l'heure de son accusé. */
  acks: Record<string, string>;
}

export function readFlash(txt: unknown): string {
  const text = typeof txt === "string" ? txt.trim() : "";
  if (!text) throw new CommsInputError("Écrivez le message Flash.");
  if (text.length > FLASH_MAX) throw new CommsInputError(`Un message Flash compte ${FLASH_MAX} caractères au plus.`);
  return text;
}

/** Ceux à qui le Flash s'adresse : les autres membres du canal, une fois chacun. */
export function flashTo(members: readonly string[], author: string): FlashMark {
  const to = members.filter((m, i) => !same(m, author) && members.findIndex((x) => same(x, m)) === i);
  if (to.length === 0) throw new CommsInputError("Personne d'autre n'est dans ce canal : le message Flash n'aurait pas de destinataire.");
  return { to, acks: {} };
}

export const awaits = (m: Message, matricule: string): boolean =>
  !!m.flash && !m.deletedAt && m.flash.to.some((x) => same(x, matricule)) && !m.flash.acks[matricule.toLowerCase()];

/** Accuser réception. Un second accusé ne change rien : l'heure du premier fait foi. */
export function acknowledge(state: CommsState, channelId: string, messageId: number, matricule: string, at: string): CommsState {
  const m = findMessage(state, channelId, messageId);
  if (!m.flash || !m.flash.to.some((x) => same(x, matricule))) throw new CommsNotFoundError("Ce message n'attend pas votre accusé.");
  if (m.flash.acks[matricule.toLowerCase()]) return state;
  if (m.deletedAt) throw new CommsStateError("Ce message a été supprimé par son auteur.");
  const flash: FlashMark = { ...m.flash, acks: { ...m.flash.acks, [matricule.toLowerCase()]: at } };
  return { ...state, messages: { ...state.messages, [channelId]: state.messages[channelId].map((x) => (x.id === messageId ? { ...x, flash } : x)) } };
}

/** Les Flash que ce compte n'a pas encore accusés, du plus ancien au plus récent. */
export function pendingFlashes(state: CommsState, matricule: string): { channelId: string; message: Message }[] {
  return Object.entries(state.messages)
    .flatMap(([channelId, list]) => list.filter((m) => awaits(m, matricule)).map((message) => ({ channelId, message })))
    .sort((a, b) => a.message.id - b.message.id);
}
