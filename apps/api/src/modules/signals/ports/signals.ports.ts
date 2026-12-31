// ============================================================================
// IRIS — ports des signalements : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { Signal, SignalSeverity, SignalsState } from "@/modules/signals/domain/signals";

export interface SignalsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): SignalsState;
  save(state: SignalsState): void;
}
export const SIGNALS_STORE = Symbol("SIGNALS_STORE");

/** Celui qui agit, tel que la session le donne. */
export interface SignalActor {
  username: string;
  role: string;
}

/** Ce qu'on retouche en confirmant : la fiche de l'incident part du signalement. */
export interface IncidentDraft {
  type: string;
  title: string;
  sev: SignalSeverity;
}

/** Les incidents : en ouvrir un, retrouver ceux qui sont ouverts. */
export interface SignalIncidents<A extends SignalActor = SignalActor> {
  knowsType(type: string): boolean;
  /** Ouvre l'incident avec toutes ses suites (canal, alertes) et rend son identifiant. */
  open(signal: Signal, draft: IncidentDraft, by: A): string;
  /** L'incident est-il ouvert et vu de ce compte ? */
  isOpenFor(incidentId: string, by: A): boolean;
  /** Une ligne au fil de l'incident auquel le signalement est rattaché. */
  note(incidentId: string, line: string): void;
}
export const SIGNAL_INCIDENTS = Symbol("SIGNAL_INCIDENTS");

/** Nom affiché d'un compte (grade et nom). */
export interface SignalsDirectory {
  nameOf(username: string): string;
}
export const SIGNALS_DIRECTORY = Symbol("SIGNALS_DIRECTORY");

/** Prévient ceux qui tranchent, puis celui qui a signalé ; et les postes ouverts, que le registre a changé. */
export interface SignalsEvents {
  received(signal: Signal): void;
  decided(signal: Signal): void;
}
export const SIGNALS_EVENTS = Symbol("SIGNALS_EVENTS");

export interface SignalsClock {
  now(): Date;
}
export const SIGNALS_CLOCK = Symbol("SIGNALS_CLOCK");
