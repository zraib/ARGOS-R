// ============================================================================
// lib/map/around.ts — ce qu'il y a autour d'un point
//
// Devant une opération ou un lieu choisi sur la carte, la question est toujours
// la même : quelle unité prête, quel hôpital avec des lits, quel abri avec des
// places est le plus proche ? Distances à vol d'oiseau : elles classent, elles
// ne promettent pas une heure d'arrivée.
// ============================================================================

import type { Shelter } from "@/lib/data/modules";
import { distKmExact } from "@/lib/geo";
import { freeBeds } from "@/lib/hospitals";
import type { Hospital, Unit } from "@/lib/types";

export interface Near<T> {
  item: T;
  km: number;
}

function closest<T>(from: [number, number], items: readonly T[], at: (x: T) => [number, number] | null | undefined): Near<T> | null {
  let best: Near<T> | null = null;
  for (const item of items) {
    const ll = at(item);
    if (!ll) continue;
    const km = distKmExact(from, ll);
    if (!best || km < best.km) best = { item, km };
  }
  return best;
}

export interface Around {
  /** Unité prête, à sa garnison. */
  unit: Near<Unit> | null;
  /** Hôpital qui déclare au moins un lit libre ; à défaut de déclaration, le plus proche. */
  hospital: Near<Hospital> | null;
  /** Abri où il reste des places. */
  shelter: Near<Shelter> | null;
}

export function aroundPoint(from: [number, number], d: { units: readonly Unit[]; hospitals: readonly Hospital[]; shelters: readonly Shelter[] }): Around {
  return {
    unit: closest(from, d.units.filter((u) => u.dispo === "ready"), (u) => u.ll),
    hospital: closest(from, d.hospitals.filter((h) => freeBeds(h) !== 0), (h) => h.ll),
    shelter: closest(from, d.shelters.filter((s) => s.capacity > s.occupants), (s) => s.ll),
  };
}
