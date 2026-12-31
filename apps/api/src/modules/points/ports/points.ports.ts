// ============================================================================
// IRIS — ports des points d'opération : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { PointAudience, PointDesk, PointsState, SituationPoint } from "@/modules/points/domain/points";

export interface PointsStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): PointsState;
  save(state: PointsState): void;
}
export const POINTS_STORE = Symbol("POINTS_STORE");

/** Celui qui écrit, tel que la session le donne. */
export interface PointActor {
  username: string;
  role: string;
}

/** L'opération dont on parle. */
export interface PointIncidents {
  /** Ouverte : ni close, ni archivée. */
  isOpen(incidentId: string): boolean;
  /** Qui la conduit : un PC FAR, ou le PC opérationnel tant qu'il n'y en a pas. */
  desk(incidentId: string): PointDesk;
  /** Ses chiffres à cette heure. Ce que les civils lisent ne compte ni les unités militaires, ni leurs pertes. */
  figures(incidentId: string, audience: PointAudience, desk: PointDesk): Record<string, number>;
  /** Le moyen militaire que ce texte nomme et que les autorités civiles de cette opération ne voient pas. */
  hiddenMeansIn(incidentId: string, text: string): string | undefined;
  note(incidentId: string, line: string, audience: PointAudience): void;
}
export const POINT_INCIDENTS = Symbol("POINT_INCIDENTS");

/** Nom affiché d'un compte (grade et nom). */
export interface PointsDirectory {
  nameOf(username: string): string;
}
export const POINTS_DIRECTORY = Symbol("POINTS_DIRECTORY");

/** Prévient ceux à qui le point s'adresse. */
export interface PointsEvents {
  published(point: SituationPoint): void;
}
export const POINTS_EVENTS = Symbol("POINTS_EVENTS");

export interface PointsClock {
  now(): Date;
}
export const POINTS_CLOCK = Symbol("POINTS_CLOCK");
