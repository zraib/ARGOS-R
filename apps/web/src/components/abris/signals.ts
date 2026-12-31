// ============================================================================
// IRIS — Abris : leurs états traduits vers le signal de la console
//
// La saturation (disponible, tendu, saturé), l'encadrement et le ravitaillement
// d'un abri se lisent sur l'échelle unique de la console (`Signal`). Les
// seuils restent ceux de `lib/entites` : 75 % tendu, 92 % saturé.
// ============================================================================

import type { Signal } from "@/components/console";
import type { Niveau, ShelterFamily } from "@/lib/entites";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";

/** Saturation, encadrement : nominal, tendu, critique. */
export const NIVEAU_SIGNAL: Record<Niveau, Signal> = { ok: "ok", tendu: "warn", critique: "crit" };

/** Ravitaillement déclaré sur la fiche. */
export const SUPPLY_SIGNAL: Record<"ok" | "low" | "critical", Signal> = { ok: "ok", low: "warn", critical: "crit" };

/** Ordre du rail : disponible, tendu, saturé. */
export const SATURATIONS: readonly Niveau[] = ["ok", "tendu", "critique"];

/** Bâtiment (tracé local : le registre d'icônes n'a pas d'immeuble générique). */
const BUILDING = "M4 21V6l8-3 8 3v15 M2 21h20 M8 9h2 M14 9h2 M8 13h2 M14 13h2 M10 21v-4h4v4";

/** Un bâtiment et sa tente : l'abri hybride. */
const HYBRID = "M2 21h20 M3 21V7l5-3 5 3v5 M6 9h1 M9 9h1 M6 13h1 M9 13h1 M9 21l6-9 6 9 M15 21v-4";

/** L'icône d'une famille d'abris, dans l'insigne. */
export const FAMILY_ICON: Record<ShelterFamily, string> = { tentes: UI_ICONS.tent, dur: BUILDING, hybride: HYBRID, unknown: NAV_ICONS.shelters };
