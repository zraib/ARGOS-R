// ============================================================================
// IRIS — tableau de bord d'Hospinet : lectures pures
//
// Mêmes règles que la liste (`lib/soins.ts`) : seuls les établissements qui
// ont DÉCLARÉ leur occupation comptent, un lit réservé n'est plus libre, un
// établissement est tendu à 75 % et saturé à 92 %.
// ============================================================================

import { fieldFree } from "@/lib/field-hospitals";
import { assignableBeds, freeIcu, hospitalLoad, hospitalOccupancy } from "@/lib/soins";
import type { FieldHospital, Hospital } from "@/lib/types";

const share = (n: number, total: number): number | null => (total > 0 ? Math.round((100 * n) / total) : null);

export interface PressurePoint {
  hospital: Hospital;
  /** Occupation des lits (0–100). */
  beds: number;
  /** Occupation de la réanimation (0–100). */
  icu: number;
}

/** Les établissements qui ont une réanimation et ont déclaré : leur position sur « lits × réanimation ». */
export function pressurePoints(hospitals: readonly Hospital[]): PressurePoint[] {
  return hospitals
    .filter((h) => h.reportedAt && h.rea > 0)
    .map((h) => ({ hospital: h, beds: Math.min(100, hospitalOccupancy(h) ?? 0), icu: Math.min(100, share(h.reaOcc, h.rea) ?? 0) }))
    .sort((a, b) => b.beds + b.icu - (a.beds + a.icu) || a.hospital.nom.localeCompare(b.hospital.nom, "fr"));
}

export interface CareRegion {
  region: string;
  /** Établissements déclarés, et tous ceux de la région. */
  declared: number;
  hospitals: number;
  beds: number;
  free: number;
  /** Occupation des lits, puis de la réanimation (0–100) ; `null` sans lit. */
  occupancy: number | null;
  icu: number;
  icuFree: number;
  icuOccupancy: number | null;
  saturated: number;
  tight: number;
}

/** Une ligne par région, la plus chargée d'abord. `none` nomme les établissements sans région. */
export function careRegions(hospitals: readonly Hospital[], none: string): CareRegion[] {
  const groups = new Map<string, Hospital[]>();
  for (const h of hospitals) groups.set(h.region || none, [...(groups.get(h.region || none) ?? []), h]);
  return [...groups.entries()]
    .map(([region, all]) => {
      const list = all.filter((h) => h.reportedAt);
      const sum = (get: (h: Hospital) => number) => list.reduce((n, h) => n + get(h), 0);
      const beds = sum((h) => h.lits);
      const icu = sum((h) => h.rea);
      return {
        region,
        declared: list.length,
        hospitals: all.length,
        beds,
        free: sum((h) => assignableBeds(h) ?? 0),
        occupancy: share(sum((h) => h.occ), beds),
        icu,
        icuFree: sum((h) => freeIcu(h) ?? 0),
        icuOccupancy: share(sum((h) => Math.min(h.rea, h.reaOcc)), icu),
        saturated: list.filter((h) => hospitalLoad(h) === "saturated").length,
        tight: list.filter((h) => hospitalLoad(h) === "tight").length,
      };
    })
    .sort((a, b) => (b.occupancy ?? -1) - (a.occupancy ?? -1) || a.region.localeCompare(b.region, "fr"));
}

/** Les hôpitaux de campagne ouverts, le plus plein d'abord. */
export function fieldRows(list: readonly FieldHospital[]): { field: FieldHospital; pct: number; free: number }[] {
  return list
    .map((field) => ({ field, pct: share(field.occ, field.cap) ?? 0, free: fieldFree(field) }))
    .sort((a, b) => b.pct - a.pct || a.field.nom.localeCompare(b.field.nom, "fr"));
}

/** Où orienter les patients : ni saturé, un lit à attribuer et une réanimation libre ; les plus de lits d'abord. */
export function receivers(hospitals: readonly Hospital[], max = 6): Hospital[] {
  return hospitals
    .filter((h) => hospitalLoad(h) !== "saturated" && (assignableBeds(h) ?? 0) > 0 && (freeIcu(h) ?? 0) > 0)
    .sort((a, b) => (assignableBeds(b) ?? 0) - (assignableBeds(a) ?? 0) || (freeIcu(b) ?? 0) - (freeIcu(a) ?? 0) || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, max);
}
