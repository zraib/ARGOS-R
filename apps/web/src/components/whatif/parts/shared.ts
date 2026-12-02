// Aides partagées par les composants de WhatIfPageShell.tsx (extraites, exportées).
import type { ModulesDict } from "@/lib/i18n/modules";
import { FLUX_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import {
  DEFAULT_DELTAS,
  type WhatIfDeltas,
  } from "@/lib/ai/whatif/types";

export function cn(...parts: unknown[]): string {
  return parts.filter(Boolean).join(" ");
}

export const haversineKm = (a: [number, number], b: [number, number]): number => {
  const R = 6371;
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLng = ((b[0] - a[0]) * Math.PI) / 180;
  const la1 = (a[1] * Math.PI) / 180;
  const la2 = (b[1] * Math.PI) / 180;
  const hh =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(hh)));
};

export const parseISO = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
};

/**
 * Familles de leviers. Le classement dit le SENS de chaque curseur sans
 * recourir à la couleur : pousser un levier de réponse fait baisser le risque,
 * pousser un aléa ou alourdir le bilan le fait monter.
 */
export type LeverGroup = "response" | "hazard" | "toll";
export const LEVER_GROUPS: LeverGroup[] = ["response", "hazard", "toll"];

export interface SliderCfg {
  key: keyof WhatIfDeltas;
  group: LeverGroup;
  icon: string;
  /** Clé du libellé dans `ModulesDict["whatif"]`. */
  labelKey: keyof ModulesDict["whatif"];
  min: number;
  max: number;
  step: number;
  /** Clé de l'unité dans `ModulesDict["whatif"]`. */
  unitKey: keyof ModulesDict["whatif"];
  /** si true, la valeur "max" = empiré, sinon max = améliore */
  higherIsWorse?: boolean;
  fmt?: (v: number) => string;
}

export const SLIDERS: SliderCfg[] = [
  {
    key: "aggravationPct",
    group: "response",
    icon: UI_ICONS.alert,
    labelKey: "slider_severity",
    min: -50,
    max: 50,
    step: 5,
    unitKey: "unit_pts",
    higherIsWorse: false,
    fmt: (v) => (v > 0 ? `+${v}` : `${v}`),
  },
  {
    key: "addUnits",
    group: "response",
    icon: UI_ICONS.truck,
    labelKey: "slider_units",
    min: 0,
    max: 10,
    step: 1,
    unitKey: "unit_units",
    higherIsWorse: false,
    fmt: (v) => `+${v}`,
  },
  {
    key: "addHospitalBeds",
    group: "response",
    icon: UI_ICONS.beds,
    labelKey: "slider_beds",
    min: 0,
    max: 200,
    step: 10,
    unitKey: "unit_beds",
    higherIsWorse: false,
    fmt: (v) => `+${v}`,
  },
  {
    key: "windMult",
    group: "hazard",
    icon: FLUX_ICONS.wind,
    labelKey: "slider_wind",
    min: 0.5,
    max: 2,
    step: 0.05,
    unitKey: "unit_times",
    higherIsWorse: true,
    fmt: (v) => v.toFixed(2),
  },
  {
    key: "rainAddMm",
    group: "hazard",
    icon: FLUX_ICONS.rain,
    labelKey: "slider_rain",
    min: 0,
    max: 200,
    step: 10,
    unitKey: "unit_mm",
    higherIsWorse: true,
    fmt: (v) => `+${v}`,
  },
  {
    key: "seismicAddMag",
    group: "hazard",
    icon: NAV_ICONS.seismic || UI_ICONS.alert,
    labelKey: "slider_mag",
    min: 0,
    max: 1,
    step: 0.1,
    unitKey: "unit_mw",
    higherIsWorse: true,
    fmt: (v) => (v > 0 ? `+${v.toFixed(1)}` : "0"),
  },
  {
    key: "addCasualties",
    group: "toll",
    icon: UI_ICONS.alert || UI_ICONS.alert,
    labelKey: "slider_casualties",
    min: 0,
    max: 200,
    step: 10,
    unitKey: "unit_people",
    higherIsWorse: true,
    fmt: (v) => `+${v}`,
  },
  {
    key: "addAffected",
    group: "toll",
    icon: UI_ICONS.users,
    labelKey: "slider_affected",
    min: 0,
    max: 1000,
    step: 50,
    unitKey: "unit_people",
    higherIsWorse: true,
    fmt: (v) => `+${v}`,
  },
];

/** Nombre de leviers écartés de leur valeur de base. */
export function changedLevers(deltas: WhatIfDeltas): number {
  return SLIDERS.filter((s) => deltas[s.key] !== DEFAULT_DELTAS[s.key]).length;
}

/** Écart signé, tel qu'il se lit : « +12 », « −4 », « ±0 ». */
export function signed(delta: number): string {
  if (delta === 0) return "±0";
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}

/**
 * Durée écoulée, compacte : « 45 min », « 3 h 07 ». Les isolats de direction
 * (U+2066 … U+2069) gardent l'ordre des chiffres dans une phrase en arabe.
 */
export function fmtDuration(min: number): string {
  const d = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
  return `\u2066${d}\u2069`;
}

// Flèches de sens d'un écart. La forme porte l'information ; la couleur ne
// fait que la redoubler.
export const DELTA_ICONS = {
  up: "M12 19V5 M5 12l7-7 7 7",
  down: "M12 5v14 M19 12l-7 7-7-7",
  flat: "M5 12h14",
  /** Flèche « devient », entre la valeur d'avant et celle d'après. */
  to: "M5 12h14 M13 6l6 6-6 6",
} as const;

/**
 * Valeurs d'avant et d'après d'un score, cohérentes avec l'écart du moteur.
 * Le moteur arrondit l'écart à part : arrondir chaque valeur de son côté
 * afficherait parfois « 62 → 73 » à côté de « +12 ». On part donc de la valeur
 * d'avant et on lui ajoute l'écart annoncé.
 */
export function beforeAfter(base: number, delta: number): { before: number; after: number } {
  const before = Math.round(base);
  return { before, after: Math.max(0, Math.min(100, before + delta)) };
}

/** Teinte d'une jauge selon le sens de l'écart ; la couleur de section quand rien ne bouge. */
export function deltaFill(delta: number): string {
  return delta > 0 ? "bg-danger-500" : delta < 0 ? "bg-emerald-500" : "bg-sec/70";
}
