import type { TrackedThing, TrackerTarget } from "@/modules/tracking/tracking.types";
import type { Side } from "@/shared/sides";

// ============================================================================
// IRIS — ce que le suivi demande aux registres (ADR 0067)
//
// Un traceur équipe un moyen qui EXISTE : une unité, un véhicule, une personne,
// un article. Le suivi ne tient aucun registre ; il demande à ceux qui les
// tiennent comment s'appelle ce moyen, à qui il est et où il sert.
// ============================================================================

export interface TrackedMeans {
  /** Le moyen, tel que son registre le dit aujourd'hui ; `undefined` s'il n'y est pas, ou plus. */
  find(target: TrackerTarget): TrackedThing | undefined;
}

export const TRACKED_MEANS = Symbol("TRACKED_MEANS");

/** Le compte qui partage sa position. */
export interface SharingPerson {
  name: string;
  side: Side;
  /** Le chef d'une unité dit où elle est ; les autres, où ils sont. */
  target: TrackerTarget | null;
  /** L'opération où il est déployé. */
  incidentId: string | null;
}

export interface SharingPeople {
  find(account: string): SharingPerson | undefined;
}

export const SHARING_PEOPLE = Symbol("SHARING_PEOPLE");
