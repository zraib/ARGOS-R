// Aides partagées par les composants de la synthèse Hospinet.

import { formatNumber, formatPercent } from "@/lib/i18n/format";
import { loadLevel, type LoadLevel } from "@/components/responsibility/Shared";

/** Entier avec les séparateurs de la langue de l'interface. */
export function fmtInt(n: number): string {
  return formatNumber(n);
}

/** Pourcentage borné à 0–100, écrit dans la langue de l'interface. */
export function fmtPct(n: number): string {
  return formatPercent(Math.max(0, Math.min(100, Math.round(n))));
}

/** Palier d'occupation d'Hospinet : saturé à 92 %, en tension dès 75 %. */
export function occLevel(pct: number): LoadLevel {
  return loadLevel(pct, 92);
}

/** Trait d'un graphique SVG au palier de charge. */
export const LOAD_STROKE: Record<LoadLevel, string> = {
  ok: "stroke-emerald-500",
  tight: "stroke-amber-500",
  critical: "stroke-danger-500",
};

/** Clé du libellé d'occupation dans `ModulesDict["hospinet"]` — traduit à l'affichage. */
export function occLabelKey(pct: number): "occ_saturated" | "occ_tight" | "occ_comfortable" {
  if (pct >= 92) return "occ_saturated";
  if (pct >= 75) return "occ_tight";
  return "occ_comfortable";
}

export interface KpiProps {
  icon: string;
  label: string;
  primary: string;
  /** Unité du chiffre, en petit à sa suite (« ambulances »). */
  unit?: string;
  secondary?: string;
  /** Teinte d'ÉTAT du chiffre ; `neutral` quand il ne dit pas un état. */
  tint?: "neutral" | "green" | "orange" | "red";
}

export const TINT: Record<NonNullable<KpiProps["tint"]>, { chip: string; primary: string }> = {
  neutral: { chip: "bg-surface-3 text-fg-2", primary: "text-fg" },
  green: { chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", primary: "text-emerald-700 dark:text-emerald-400" },
  orange: { chip: "bg-amber-500/15 text-amber-800 dark:text-amber-400", primary: "text-amber-800 dark:text-amber-400" },
  red: { chip: "bg-danger-500/15 text-red-700 dark:text-danger-400", primary: "text-red-700 dark:text-danger-400" },
};

/** Graphique dont le détail est ouvert. */
export type ExpandedKey = "occ" | "svc" | "net" | null;
