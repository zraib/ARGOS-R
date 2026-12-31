// ============================================================================
// IRIS — ports des communiqués : ce dont le cas d'usage a besoin du dehors
// ============================================================================

import type { Release, ReleasesState } from "@/modules/releases/domain/releases";

export interface ReleasesStore {
  /** L'état enregistré, ou celui de départ (vide, ou la démonstration). */
  load(): ReleasesState;
  save(state: ReleasesState): void;
}
export const RELEASES_STORE = Symbol("RELEASES_STORE");

/** Celui qui agit, tel que la session le donne. */
export interface ReleaseUser {
  username: string;
  role: string;
}

/** Qui vérifie pour les militaires : le PC FAR de l'opération, ou le COIA tant qu'aucun n'est en place. */
export type ReleaseDesk = "far" | "coia";

export interface ReleaseIncidents {
  /** On communique encore après la clôture ; plus après l'archivage. */
  isKept(incidentId: string): boolean;
  /** Le nom d'un moyen militaire que ce texte cite, qu'il soit partagé ou non. */
  militaryNameIn(text: string): string | undefined;
  /** Le nom d'un moyen militaire que les autorités civiles de cette opération ne voient pas. */
  hiddenNameIn(incidentId: string, text: string): string | undefined;
  note(incidentId: string, line: string): void;
}
export const RELEASE_INCIDENTS = Symbol("RELEASE_INCIDENTS");

/** Les postes du circuit, et le nom affiché d'un compte. */
export interface ReleaseDirectory {
  nameOf(username: string): string;
  deskOf(incidentId: string): ReleaseDesk;
}
export const RELEASE_DIRECTORY = Symbol("RELEASE_DIRECTORY");

/** Prévient ceux dont c'est le tour. */
export interface ReleaseEvents {
  moved(release: Release): void;
  /** Un brouillon a changé : les écrans relisent, personne n'est alerté. */
  changed(): void;
}
export const RELEASE_EVENTS = Symbol("RELEASE_EVENTS");

export interface ReleaseClock {
  now(): Date;
}
export const RELEASE_CLOCK = Symbol("RELEASE_CLOCK");
