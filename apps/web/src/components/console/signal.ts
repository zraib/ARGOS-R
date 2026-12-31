// ============================================================================
// IRIS — console de réseau : le vocabulaire des états
//
// Une seule échelle pour OPSnet, Hospinet et Abris : nominal, en cours,
// tendu, élevé, critique, et « sans donnée ». Chaque écran traduit son propre
// état (disponibilité d'une unité, charge d'un hôpital, saturation d'un abri)
// vers ce signal ; la console ne connaît que lui. Les classes reprennent les
// paires du design system (docs/11-design-system.md, § couleurs d'état) : un
// texte garde 4,5:1 sur blanc comme sur fond sombre, et un état n'est jamais
// porté par la couleur seule (un libellé l'accompagne toujours).
// ============================================================================

import type { Unit } from "@/lib/types";

export type Signal = "ok" | "info" | "warn" | "high" | "crit" | "idle";

/** Texte d'un état (libellé, chiffre). */
export const SIGNAL_TEXT: Record<Signal, string> = {
  ok: "text-emerald-700 dark:text-emerald-400",
  info: "text-blue-700 dark:text-blue-400",
  warn: "text-amber-800 dark:text-amber-400",
  high: "text-orange-800 dark:text-orange-400",
  crit: "text-red-700 dark:text-danger-400",
  idle: "text-fg-3",
};

/** Aplat d'un état : jauge, segment, pastille. */
export const SIGNAL_FILL: Record<Signal, string> = {
  ok: "bg-emerald-500",
  info: "bg-blue-500",
  warn: "bg-amber-500",
  high: "bg-orange-500",
  crit: "bg-danger-500",
  idle: "bg-fg-3/50",
};

/** Halo d'un point d'état (anneau doux autour de la pastille). */
export const SIGNAL_HALO: Record<Signal, string> = {
  ok: "ring-[3px] ring-emerald-500/20",
  info: "ring-[3px] ring-blue-500/20",
  warn: "ring-[3px] ring-amber-500/25",
  high: "ring-[3px] ring-orange-500/25",
  crit: "ring-[3px] ring-danger-500/25",
  idle: "",
};

/** Liseré de bord d'une carte selon son état. */
export const SIGNAL_EDGE: Record<Signal, string> = {
  ok: "bg-emerald-500/80",
  info: "bg-blue-500/80",
  warn: "bg-amber-500/90",
  high: "bg-orange-500/90",
  crit: "bg-danger-500",
  idle: "bg-line-strong",
};

/**
 * Charge (occupation, engagement) vers un signal : nominal sous `tight`,
 * tendu jusqu'à `critical`, critique au-delà. Inconnue : sans donnée.
 */
export function loadSignal(pct: number | null | undefined, critical = 90, tight = 75): Signal {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "idle";
  if (pct >= critical) return "crit";
  if (pct >= tight) return "warn";
  return "ok";
}

/** Disponibilité (préparation) vers un signal : l'inverse d'une charge. */
export function readinessSignal(pct: number | null | undefined): Signal {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "idle";
  if (pct >= 80) return "ok";
  if (pct >= 60) return "warn";
  return "crit";
}

/** La posture d'une unité : prête, en attente, déjà engagée. */
export const DISPO_SIGNAL: Record<Unit["dispo"], Signal> = { ready: "ok", standby: "warn", deployed: "info" };
