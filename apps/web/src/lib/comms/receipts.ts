// ============================================================================
// IRIS — accusés de lecture : ce que les coches et les « lu par » disent
//
// Le serveur tient, pour chaque lecteur, jusqu'où il a lu (et, dans une
// conversation directe, jusqu'où les messages sont arrivés sur son poste).
// Une coche : envoyé. Deux : remis. Deux, colorées : lu. Pur, pour être testé
// seul.
// ============================================================================

import type { ChannelMember, ChannelThread } from "@/lib/types";

export type ReceiptState = "sent" | "delivered" | "read";
type Marks = Pick<ChannelThread, "read" | "delivered">;

const reached = (marks: Record<string, number>, matricule: string, id: number) => (marks[matricule.toLowerCase()] ?? 0) >= id;

/** L'état d'un de MES messages vis-à-vis du correspondant `other`. */
export function receiptState(messageId: number, other: string | undefined, marks: Marks): ReceiptState {
  if (!other) return "sent";
  if (reached(marks.read, other, messageId)) return "read";
  return reached(marks.delivered, other, messageId) ? "delivered" : "sent";
}

/** Ceux qui ont lu un message, hors de son auteur. */
export function readersOf(messageId: number, author: string | undefined, members: readonly ChannelMember[], marks: Marks): ChannelMember[] {
  return members.filter((p) => p.basis === "member" && p.matricule.toLowerCase() !== author?.toLowerCase() && reached(marks.read, p.matricule, messageId));
}

/** Un accusé reçu par le flux. Lire, c'est avoir reçu ; un accusé en retard ne fait pas reculer la marque. */
export function applyReceipt<T extends Marks>(thread: T, by: string, state: "delivered" | "read", upToId: number): T {
  const who = by.toLowerCase();
  const forward = (marks: Record<string, number>) => ((marks[who] ?? 0) >= upToId ? marks : { ...marks, [who]: upToId });
  const delivered = forward(thread.delivered);
  const read = state === "read" ? forward(thread.read) : thread.read;
  return delivered === thread.delivered && read === thread.read ? thread : { ...thread, delivered, read };
}
