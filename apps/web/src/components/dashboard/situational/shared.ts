// ============================================================================
// IRIS — conscience situationnelle : vocabulaire partagé de ses composants
//
// Tout ce qui colore un élément est ICI, en classes du design system : un ton
// (critique, tendu, nominal, neutre) donne la pastille, l'encre du chiffre, le
// remplissage de la jauge et le badge. Aucune couleur écrite en dur : les états
// prennent le rouge, l'ambre et le vert de la plateforme ; le neutre prend les
// tokens du thème. L'or reste l'accent : il ne dit jamais un état.
//
// Un état n'est jamais porté par la couleur seule : chaque tuile écrit aussi
// son niveau (badge, libellé, chiffre).
// ============================================================================

import type { ModulesDict } from "@/lib/i18n/modules";
import type { AnticipationDict } from "@/lib/i18n/areas/anticipation.fr";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS, KPI_ICONS, FLUX_ICONS, TYPE_ICONS } from "@/lib/icons";
import type { GlobalAlertLevel } from "@/lib/ai/situational/types";

export const ICONS: Record<string, string> = { ...FLUX_ICONS, ...KPI_ICONS, ...UI_ICONS, ...TYPE_ICONS };

export type IconName = keyof typeof ICONS;

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export type Props = { className?: string; bare?: boolean };

// ---------- tons ----------
export type ToneFill = "critique" | "tendu" | "nominal" | "neutre";

/**
 * Habillage d'un ton : pastille d'icône ou de rang (`chip`), encre d'un chiffre
 * (`text`), remplissage d'une jauge (`fill`), badge de niveau (`badge`).
 *
 * Les encres sont plus sombres en thème clair (`red-700`, `amber-800`,
 * `emerald-700`) : le rouge et l'ambre vifs ne passent pas 4,5:1 sur blanc en
 * petit corps.
 */
export const TONE_CLS: Record<ToneFill, { chip: string; text: string; fill: string; badge: string }> = {
  critique: {
    chip: "bg-danger-500/15 text-red-700 dark:text-danger-400",
    text: "text-red-700 dark:text-danger-400",
    fill: "bg-danger-500",
    badge: "bg-danger-500/15 text-red-700 dark:text-danger-400",
  },
  tendu: {
    chip: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
    text: "text-amber-800 dark:text-amber-400",
    fill: "bg-amber-500",
    badge: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  },
  nominal: {
    chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    text: "text-emerald-700 dark:text-emerald-400",
    fill: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  neutre: {
    chip: "bg-surface-3 text-fg-2",
    text: "text-fg",
    fill: "bg-fg-3",
    badge: "bg-surface-3 text-fg-2",
  },
};

/** Badge de niveau : même forme partout dans le panneau. */
export const BADGE = "inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold";

/** Surface d'une tuile posée DANS un panneau : en retrait, cernée d'un trait fin. */
export const TUILE = "rounded-xl border border-line bg-surface-2 p-3";

// ---------- niveau global ----------
/**
 * Niveau global → habillage. Les quatre niveaux reprennent les couleurs du
 * niveau d'alerte national de la barre du haut (vert, ambre, orange, rouge) :
 * deux échelles à quatre crans, une seule lecture.
 */
export const LEVEL_META: Record<
  GlobalAlertLevel,
  { labelKey: keyof ModulesDict["situational"]; text: string; dot: string; chip: string; stroke: string; pulse: boolean }
> = {
  calme: {
    labelKey: "level_calme",
    text: "text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-500",
    chip: "bg-emerald-500/10",
    stroke: "stroke-emerald-500",
    pulse: false,
  },
  surveillance: {
    labelKey: "level_surveillance",
    text: "text-amber-800 dark:text-amber-400",
    dot: "bg-amber-500",
    chip: "bg-amber-500/15",
    stroke: "stroke-amber-500",
    pulse: false,
  },
  vigilance: {
    labelKey: "level_vigilance",
    text: "text-orange-800 dark:text-orange-400",
    dot: "bg-orange-500",
    chip: "bg-orange-500/15",
    stroke: "stroke-orange-500",
    pulse: false,
  },
  alerte_rouge: {
    labelKey: "level_alerte_rouge",
    text: "text-red-700 dark:text-danger-400",
    dot: "bg-danger-500",
    chip: "bg-danger-500/15",
    stroke: "stroke-danger-500",
    pulse: true,
  },
};

/** Clé du libellé de niveau de risque dans `ModulesDict["situational"]`. */
export const NIV_KEY: Record<"faible" | "modere" | "eleve" | "critique", keyof ModulesDict["situational"]> = {
  faible: "niv_faible", modere: "niv_modere", eleve: "niv_eleve", critique: "niv_critique",
};

/** Impact d'un facteur critique → ton. */
export const IMPACT_TONE: Record<"haut" | "moyen" | "faible", ToneFill> = {
  haut: "critique", moyen: "tendu", faible: "nominal",
};

/** Niveau de risque → ton (mêmes seuils que l'occupation hospitalière). */
export const NIV_TONE: Record<"faible" | "modere" | "eleve" | "critique", ToneFill> = {
  critique: "critique", eleve: "tendu", modere: "neutre", faible: "nominal",
};

/** Gravité d'un point chaud → ton. */
export const SEV_TONE: Record<"high" | "medium" | "low", ToneFill> = {
  high: "critique", medium: "tendu", low: "neutre",
};

// ---------- durées ----------
/** Gabarits de durée du dictionnaire de l'aire (`anticipation.pred`). */
export type DurLabels = Pick<AnticipationDict["pred"], "dur_min" | "dur_h" | "dur_h_min" | "dur_over_48h">;

/**
 * Durée lisible à partir de minutes : « 45 min », « 2 h », « 2 h 30 min »,
 * « plus de 48 h » au-delà de deux jours. Les unités viennent du dictionnaire :
 * elles suivent la langue de l'interface.
 */
export function fmtDur(min: number, d: DurLabels): string {
  if (!Number.isFinite(min) || min <= 0) return tpl(d.dur_min, { m: 0 });
  if (min >= 60 * 48) return d.dur_over_48h;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return tpl(d.dur_min, { m });
  if (m === 0) return tpl(d.dur_h, { h });
  return tpl(d.dur_h_min, { h, m });
}

export type BarRow = {
  icon: IconName; label: string; main: string; sub?: string;
  pct: number; tone: ToneFill;
};
