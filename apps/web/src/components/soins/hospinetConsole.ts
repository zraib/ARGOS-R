// ============================================================================
// IRIS — Hospinet dans la console de réseau : catégories et charge
//
// L'ordre des rangs : le réseau militaire d'abord (il tient l'urgence de
// masse), puis les CHU, les CHR, les centres provinciaux et hôpitaux locaux ;
// chaque hôpital de campagne suit son réseau. Les sigles (MIL, CHU, CHR, CHP)
// et les noms des rangs sont dans l'aire « soins » (`net.kinds`) ; ici, seuls
// l'ordre et les pictogrammes, au trait 24 × 24 comme `lib/icons`.
//
// La charge d'un établissement (nominal, tendu, saturé, non déclaré ; paliers
// dans `lib/soins`) se traduit ici vers le signal de la console.
// ============================================================================

import type { HospitalKind } from "@/lib/types";
import type { HospitalLoad } from "@/lib/soins";
import type { Signal } from "@/components/console";

export const LOAD_SIGNAL: Record<HospitalLoad, Signal> = { ok: "ok", tight: "warn", saturated: "crit", unknown: "idle" };

export const HOSPITAL_KIND_ORDER: readonly HospitalKind[] = ["mil", "mil_field", "civ_univ", "civ_reg", "civ", "civ_field"];

export const HOSPITAL_KIND_ICONS: Record<HospitalKind, string> = {
  // Hexagone et croix : le réseau militaire, comme sur la carte.
  mil: "M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z M12 8.5v7 M8.5 12h7",
  // Tente et croix : une structure déployée.
  mil_field: "M3 20L12 4l9 16z M12 11v5 M9.5 13.5h5",
  // Fronton à colonnes : l'établissement universitaire.
  civ_univ: "M3 21h18 M4 10h16 M12 3l8.5 5h-17z M6.5 10v11 M10 10v11 M14 10v11 M17.5 10v11",
  // Cercle et croix : le réseau civil, comme sur la carte.
  civ_reg: "M12 3a9 9 0 100 18 9 9 0 000-18z M12 8v8 M8 12h8",
  // Bâtiment et croix : le centre provincial, l'hôpital local.
  civ: "M5 21V5a2 2 0 012-2h10a2 2 0 012 2v16 M3 21h18 M12 7v6 M9 10h6 M10 21v-4h4v4",
  civ_field: "M3 20L12 4l9 16z M12 20v-6",
};
