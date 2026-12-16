// ============================================================================
// IRIS — le service morgue dans la console de réseau : échelons et charge
//
// Les sites se rangent comme les établissements de Hospinet : les instituts
// médico-légaux (IML) d'abord, puis les chambres mortuaires (CHM), puis les
// morgues mobiles (MOB). Les sigles sont dans l'aire « console »
// (`morgues.code`) ; ici, l'ordre, les pictogrammes (au trait 24 × 24 comme
// `lib/icons`) et la charge d'un site traduite vers le signal de la console.
// ============================================================================

import type { MorgueSite, MorgueType } from "@/lib/types";
import type { SiteLevel } from "@/lib/morgue";
import type { Signal } from "@/components/console";

export const MORGUE_LEVEL_ORDER: readonly SiteLevel[] = ["regional", "city", "mobile"];

export const MORGUE_LEVEL_ICONS: Record<SiteLevel, string> = {
  // Fronton et croix : l'institut médico-légal de la région.
  regional: "M3 21h18 M4 10h16 M12 3l8.5 5h-17z M6.5 10v11 M17.5 10v11 M12 13v5 M9.5 15.5h5",
  // Bâtiment bas surmonté d'une croix : la chambre mortuaire d'un établissement.
  city: "M3 21h18 M5 21V11h14v10 M12 3v6 M9 6h6 M9 15h2v6h-2z M13 15h2v6h-2z",
  // Conteneur sur roues : la morgue mobile.
  mobile: "M2 6h11v10H2z M13 9h4.5L21 12.5V16h-8 M5 18.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0z M15 18.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0z",
};

export const MORGUE_TYPE_ICONS: Record<MorgueType, string> = {
  hospital: MORGUE_LEVEL_ICONS.city,
  // Baraquement : une morgue temporaire.
  temporary: "M3 20V10l9-6 9 6v10z M9 20v-5h6v5",
  // Abri ouvert sur un terrain : le champ mortuaire.
  field: "M3 20h18 M5 20l7-12 7 12 M12 8V4 M10 4h4",
  truck: MORGUE_LEVEL_ICONS.mobile,
};

/** La charge d'un site telle que la console la lit. */
export type MorgueLoad = "free" | "tight" | "full" | "closed";
export const MORGUE_LOADS: readonly MorgueLoad[] = ["free", "tight", "full", "closed"];
export const MORGUE_LOAD_SIGNAL: Record<MorgueLoad, Signal> = { free: "ok", tight: "warn", full: "crit", closed: "idle" };

/** Sous tension à partir de 80 % des places, comme un établissement. */
const TIGHT = 80;

/**
 * Fermé (ou mobile replié), plein (déclaré plein ou toutes les places
 * prises), sous tension, ou disponible. `present` : les corps présents ou
 * annoncés sur le site.
 */
export function morgueLoad(site: MorgueSite, present: number): MorgueLoad {
  if (site.statut === "closed" || (site.kind === "mobile" && !site.deployment)) return "closed";
  if (site.statut === "full" || (site.capacity > 0 && present >= site.capacity)) return "full";
  if (site.capacity > 0 && (100 * present) / site.capacity >= TIGHT) return "tight";
  return "free";
}

/** L'occupation d'un site en pour cent (0 sans place). */
export function morgueOccupancy(site: Pick<MorgueSite, "capacity">, present: number): number {
  return site.capacity > 0 ? Math.min(100, (100 * present) / site.capacity) : 0;
}
