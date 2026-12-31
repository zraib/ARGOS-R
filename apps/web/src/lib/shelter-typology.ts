// ============================================================================
// IRIS — la typologie d'un abri, telle qu'on la saisit (ADR 0054)
//
// Un camp de tentes, un bâtiment en dur, ou les deux : un abri hybride. Seul le
// bâtiment se saisit en places ; les tentes donnent les leurs, et la capacité
// s'en déduit. Les fenêtres d'ouverture et de modification partagent ces
// règles ; le serveur applique les siennes (`shelter.rules.ts`).
// ============================================================================

import type { ShelterBuilding, ShelterKind } from "@/lib/data/modules";

export const SHELTER_KIND_ORDER = ["dur", "tentes", "hybride"] as const satisfies readonly ShelterKind[];
export const BUILDING_ORDER = ["dedie", "ecole", "college", "lycee", "autre"] as const satisfies readonly ShelterBuilding[];

export interface Typology {
  /** `null` : une fiche ancienne, sans type. */
  kind: ShelterKind | null;
  building: ShelterBuilding;
  tents: number;
  perTent: number;
  /** Hybride : les places du bâtiment. */
  hardCapacity: number;
  /** En dur : les places de l'abri. */
  capacity: number;
}

export const NEW_TYPOLOGY: Typology = { kind: "dur", building: "dedie", tents: 20, perTent: 6, hardCapacity: 300, capacity: 300 };

/** Les places que donne une saisie. */
export function placesOf(t: Typology): number {
  if (t.kind === "tentes") return t.tents * t.perTent;
  if (t.kind === "hybride") return t.hardCapacity + t.tents * t.perTent;
  return t.capacity;
}

/** Changer de type garde ce qui reste vrai : l'école qui reçoit des tentes garde ses places. */
export function toKind(t: Typology, kind: ShelterKind): Typology {
  if (kind === t.kind) return t;
  if (kind === "hybride") return { ...t, kind, hardCapacity: t.kind === "tentes" ? t.hardCapacity : Math.max(1, t.capacity) };
  if (kind === "dur" && t.kind === "hybride") return { ...t, kind, capacity: t.hardCapacity };
  return { ...t, kind };
}

/** Les champs qui font la typologie, et eux seuls : ce qui s'envoie au serveur. */
export function typologyFields(t: Typology) {
  const camp = { tents: t.tents, perTent: t.perTent };
  if (t.kind === "tentes") return camp;
  if (t.kind === "hybride") return { building: t.building, hardCapacity: t.hardCapacity, ...camp };
  if (t.kind === "dur") return { building: t.building, capacity: t.capacity };
  return { capacity: t.capacity };
}

/** Ce qui a changé d'une typologie à l'autre ; un autre type envoie tous ses champs. */
export function typologyChange(before: Typology, after: Typology): Partial<Omit<Typology, "kind">> & { kind?: ShelterKind } {
  const now = typologyFields(after);
  if (after.kind !== before.kind) return { ...(after.kind ? { kind: after.kind } : {}), ...now };
  const was = typologyFields(before) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(now).filter(([k, v]) => was[k] !== v));
}
