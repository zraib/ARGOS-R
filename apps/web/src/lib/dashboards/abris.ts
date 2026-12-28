// ============================================================================
// IRIS — tableau de bord des Abris : lectures pures
//
// Les repères sont ceux de l'écran (`SHELTER_RULES`, tirés de Sphère) : l'eau,
// les repas, les latrines et l'encadrement se calculent abri par abri, jamais
// sur le total, parce qu'un encadrant ne se partage pas entre deux sites.
// ============================================================================

import { SHELTER_NEEDS, orderedNeeds, type ShelterNeed } from "@/lib/shelter-needs";
import { SUPPLY_RANK, shelterNeeds, shelterReading, type ShelterNeeds, type ShelterReading } from "@/lib/entites";
import type { Shelter } from "@/lib/data/modules";

export interface ShelterRow {
  shelter: Shelter;
  reading: ShelterReading;
  needs: ShelterNeeds;
}

/** Un abri par ligne : en rupture d'abord, puis le plus plein. */
export function shelterRows(shelters: readonly Shelter[]): ShelterRow[] {
  return shelters
    .map((shelter) => ({ shelter, reading: shelterReading(shelter), needs: shelterNeeds(shelter.occupants, shelter.staff) }))
    .sort((a, b) => SUPPLY_RANK[a.shelter.supplies] - SUPPLY_RANK[b.shelter.supplies] || b.reading.pct - a.reading.pct || a.shelter.nom.localeCompare(b.shelter.nom, "fr"));
}

export interface NeedsMatrix {
  /** Besoins demandés par au moins un abri, le plus demandé d'abord. */
  columns: { need: ShelterNeed; shelters: number; people: number }[];
  rows: { shelter: Shelter; needs: ReadonlySet<ShelterNeed> }[];
}

/** Qui demande quoi : les abris qui ont coché un besoin, en colonnes les besoins demandés. */
export function needsMatrix(shelters: readonly Shelter[]): NeedsMatrix {
  const rows = shelterRows(shelters)
    .map(({ shelter }) => ({ shelter, needs: new Set(orderedNeeds(shelter.needItems)) }))
    .filter((r) => r.needs.size > 0);
  const columns = SHELTER_NEEDS.map((need) => {
    const asking = rows.filter((r) => r.needs.has(need));
    return { need, shelters: asking.length, people: asking.reduce((n, r) => n + Math.max(0, r.shelter.occupants), 0) };
  })
    .filter((c) => c.shelters > 0)
    .sort((a, b) => b.shelters - a.shelters || b.people - a.people);
  return { columns, rows };
}
