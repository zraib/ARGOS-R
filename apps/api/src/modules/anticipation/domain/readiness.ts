// ============================================================================
// IRIS — sommes-nous prêts ? (domaine pur)
//
// Une vigilance ne vaut que par ce qu'elle fait faire. Pour chaque région
// menacée (orange ou rouge), ce fichier compare l'aléa attendu à ce que la
// région a : un plan en vigueur qui le couvre, des unités prêtes, des lits
// libres, des places d'abri. Ce qui manque devient une ligne « à traiter », qui
// mène à l'écran où l'on y remédie.
//
// Pas de note sur cent : un manque a un nom, pas une moyenne. Ce que le compte
// n'a pas le droit de lire est absent, et ne produit aucune ligne.
// ============================================================================

import type { HazardKind, WatchLevel } from "@/modules/anticipation/domain/hazards";
import type { RegionOutlook } from "@/modules/anticipation/domain/outlook";

/** En dessous de cette part de lits libres, la région n'absorbe pas un afflux. */
export const TIGHT_BEDS = 0.15;
/** À partir de ce niveau, l'aléa demande une préparation. */
export const ACT_LEVEL: WatchLevel = 3;
/** Un plan se déclenche pour aujourd'hui ou demain, pas pour dans cinq jours. */
const TRIGGER_DAYS = 2;
/** Les aléas qui mettent des familles dehors. */
const DISPLACING: readonly HazardKind[] = ["quake", "flood", "rain", "fire", "cold"];

/** Un plan tel que la veille le lit. */
export interface PlanFact {
  id: string;
  name: string;
  /** En vigueur ou non. */
  active: boolean;
  triggered: boolean;
  /** Les aléas couverts. */
  hazards: readonly HazardKind[];
  /** Les régions couvertes ; vide : tout le pays. */
  regions: readonly string[];
}

/** Un plan en vigueur qui couvre l'aléa d'une région. */
export interface PlanRef {
  id: string;
  name: string;
  triggered: boolean;
}

/** Les moyens d'une région. Une part fermée au compte est absente. */
export interface RegionMeans {
  hospitals?: {
    /** Établissements de la région. */
    sites: number;
    /** Ceux qui ont déclaré leur occupation : eux seuls sont comptés dans les lits. */
    declared: number;
    beds: number;
    free: number;
  };
  shelters?: { sites: number; places: number; free: number };
  units?: {
    total: number;
    /** Unités prêtes, et leur effectif. */
    ready: number;
    readyMen: number;
  };
}

export const GAP_KINDS = ["no_plan", "plan_ready", "no_ready_unit", "beds_tight", "no_shelter"] as const;
export type GapKind = (typeof GAP_KINDS)[number];

/** Un manque à traiter, dans une région menacée. */
export interface Gap {
  kind: GapKind;
  region: string;
  hazard: HazardKind;
  level: WatchLevel;
  /** Le premier jour où l'aléa atteint ce niveau (AAAA-MM-JJ). */
  date: string;
  /** Le plan à déclencher. */
  plan?: PlanRef;
  /** Lits ou places libres, selon le manque. */
  free?: number;
  total?: number;
}

/** Les plans en vigueur qui couvrent cet aléa dans cette région : les déclenchés d'abord. */
export function plansFor(plans: readonly PlanFact[], hazard: HazardKind, region: string): PlanRef[] {
  return plans
    .filter((p) => p.active && p.hazards.includes(hazard) && (p.regions.length === 0 || p.regions.includes(region)))
    .map(({ id, name, triggered }) => ({ id, name, triggered }))
    .sort((a, b) => Number(b.triggered) - Number(a.triggered) || a.id.localeCompare(b.id));
}

/** Ce qui manque à une région pour faire face. `plans` absent : le compte ne lit pas les plans. */
export function gapsOf(region: RegionOutlook, days: readonly string[], means: RegionMeans, plans: readonly PlanFact[] | undefined): Gap[] {
  const out: Gap[] = [];
  const threats = region.hazards.filter((h) => h.level !== null && h.level >= ACT_LEVEL && h.peak);
  for (const h of threats) {
    const at = { region: region.region, hazard: h.hazard, level: h.level!, date: h.peak!.from };
    if (!plans) continue;
    const held = plansFor(plans, h.hazard, region.region);
    if (held.length === 0) out.push({ kind: "no_plan", ...at });
    else if (!held[0].triggered && days.indexOf(h.peak!.from) < TRIGGER_DAYS) out.push({ kind: "plan_ready", ...at, plan: held[0] });
  }
  // Un manque de moyens se dit une fois par région, pour l'aléa le plus grave.
  const worst = [...threats].sort((a, b) => b.level! - a.level!)[0];
  if (!worst) return out;
  const at = { region: region.region, hazard: worst.hazard, level: worst.level!, date: worst.peak!.from };
  if (means.units && means.units.ready === 0) out.push({ kind: "no_ready_unit", ...at, free: 0, total: means.units.total });
  const beds = means.hospitals;
  if (beds && beds.beds > 0 && beds.free / beds.beds < TIGHT_BEDS) out.push({ kind: "beds_tight", ...at, free: beds.free, total: beds.beds });
  const displaced = threats.find((h) => DISPLACING.includes(h.hazard));
  if (displaced && means.shelters && means.shelters.free === 0) {
    out.push({ kind: "no_shelter", ...at, hazard: displaced.hazard, level: displaced.level!, date: displaced.peak!.from, free: 0, total: means.shelters.places });
  }
  return out;
}

/** Les manques de tout le pays, du plus urgent au moins urgent. */
export function rankGaps(gaps: readonly Gap[]): Gap[] {
  return [...gaps].sort((a, b) => b.level - a.level || a.date.localeCompare(b.date) || GAP_KINDS.indexOf(a.kind) - GAP_KINDS.indexOf(b.kind) || a.region.localeCompare(b.region, "fr"));
}
