// ============================================================================
// IRIS — ports du centre de communication : ce dont il a besoin du dehors
// ============================================================================

import type { Operation, Seat } from "@/modules/comms/domain/channels";
import type { CommsState, MessageAttachment } from "@/modules/comms/domain/conversations";

export interface CommsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): CommsState;
  save(state: CommsState): void;
}
export const COMMS_STORE = Symbol("COMMS_STORE");

/** Un compte tel que l'écran le nomme. */
export interface Person {
  matricule: string;
  nom: string;
  initials: string;
  grade?: string;
  role: string;
  side: "military" | "civil";
}

export interface CommsDirectory {
  /** Un compte actif du registre, sa casse d'origine rétablie ; un jeton de développement garde son matricule. */
  personOf(matricule: string): Person | undefined;
  /** Grade et nom, tels qu'ils signent un message, et les initiales de son portrait. */
  signatureOf(matricule: string): string;
  initialsOf(matricule: string): string;
  /** Ce compte peut-il en voir un autre pour lui écrire ? */
  reachable(seat: Seat, matricule: string): Person | undefined;
  /** Tous les comptes actifs, un siège par rôle tenu. */
  seats(): Seat[];
  /** Les comptes dont le flux est ouvert, dans le rôle de leur session. */
  online(): Seat[];
}
export const COMMS_DIRECTORY = Symbol("COMMS_DIRECTORY");

export interface CommsOperations {
  /** Les opérations, ouvertes et closes, de la plus récente à la plus ancienne. */
  list(): Operation[];
}
export const COMMS_OPERATIONS = Symbol("COMMS_OPERATIONS");

/** Les pièces jointes versées sur la station. */
export interface CommsAttachments {
  find(id: string): (MessageAttachment & { by: string }) | undefined;
}
export const COMMS_ATTACHMENTS = Symbol("COMMS_ATTACHMENTS");

/** Prévient les postes, et eux seuls : ce qui part à tous les flux se lit dans tous les postes. */
export interface CommsEvents {
  message(to: readonly string[], channelId: string, message: unknown): void;
  erased(to: readonly string[], channelId: string, messageId: number, at: string): void;
  /** Un canal est apparu, a changé ou a disparu pour ces comptes : ils relisent leur liste. */
  channels(to: readonly string[], channelId: string): void;
  receipt(to: readonly string[], channelId: string, by: string, state: "delivered" | "read", upToId: number): void;
  typing(to: readonly string[], channelId: string, matricule: string, nom: string): void;
  /** Un Flash attend ces comptes, ou ne les attend plus : ils relisent ce qui les attend. */
  flash(to: readonly string[], channelId: string, messageId: number): void;
  /** `by` vient d'accuser un Flash : `count` accusés, tels que ces comptes les comptent. */
  acked(to: readonly string[], channelId: string, messageId: number, by: string, count: number): void;
  invited(to: readonly string[], channelId: string, name: string, byName: string): void;
}
export const COMMS_EVENTS = Symbol("COMMS_EVENTS");

export interface CommsClock {
  now(): Date;
}
export const COMMS_CLOCK = Symbol("COMMS_CLOCK");
