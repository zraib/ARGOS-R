"use client";

// ============================================================================
// IRIS — les encres du plan d'un abri (ADR 0054)
//
// `lib/maquette/drawing` rend des tracés ; ici chaque couche prend sa couleur,
// des tokens, donc juste dans les deux thèmes. Les traits gardent leur
// épaisseur à toutes les échelles, et les détails (portes, marches, lits)
// n'apparaissent que lorsqu'on est assez près pour les lire.
//
// Le code des formes : la toile est dorée, un mur est un trait épais, l'eau et
// les latrines sont bleues, les services sont bleu-vert avec leur pictogramme.
// ============================================================================

import { memo } from "react";
import { extent, type InkLayer, type Inks, type ServiceUnit } from "@/lib/maquette";
import type { Reading } from "@/components/abris/maquette/scene";
import { SERVICE_ICON } from "@/components/abris/maquette/texts";

/** Pixels par mètre à partir desquels chaque niveau de détail se dessine. */
const DETAIL = [2.2, 5, 10] as const;
export type Tier = 0 | 1 | 2 | 3;
export const tierOf = (pxPerM: number): Tier => DETAIL.filter((v) => pxPerM >= v).length as Tier;

const THIN = "[stroke-width:0.8]";
const INK: { layer: InkLayer; cls: string; from?: Tier }[] = [
  { layer: "paved", cls: "fill-surface-3" },
  { layer: "road", cls: "fill-line-strong/70" },
  { layer: "lane", cls: "fill-line/80" },
  { layer: "turf", cls: "fill-emerald-600/15 stroke-emerald-700/40 dark:fill-emerald-400/15 dark:stroke-emerald-400/40" },
  { layer: "turfLine", cls: `fill-none stroke-emerald-700/50 dark:stroke-emerald-300/40 ${THIN}` },
  { layer: "tree", cls: "fill-emerald-600/20 stroke-emerald-700/50 dark:fill-emerald-400/15 dark:stroke-emerald-400/50 [stroke-width:0.8]" },
  { layer: "tent", cls: "fill-or-100 stroke-or-700 dark:fill-or-900 dark:stroke-or-500 [stroke-width:1.1]" },
  { layer: "tentShade", cls: "fill-or-300/40 dark:fill-or-700/30" },
  { layer: "slab", cls: "fill-surface" },
  { layer: "roof", cls: "fill-surface-3 stroke-line-strong [stroke-width:1]" },
  { layer: "lobby", cls: "fill-surface stroke-fg-2 [stroke-width:1.2]" },
  { layer: "used", cls: "" },
  { layer: "tentLine", cls: `fill-none stroke-or-700/70 dark:stroke-or-500/70 ${THIN}`, from: 1 },
  { layer: "room", cls: "fill-none stroke-fg-3 [stroke-width:1]" },
  { layer: "bay", cls: `fill-none stroke-fg-3 ${THIN}`, from: 1 },
  { layer: "stairs", cls: `fill-none stroke-fg-3 ${THIN}`, from: 1 },
  { layer: "bed", cls: "fill-surface stroke-fg-3 [stroke-width:0.7]" },
  { layer: "taken", cls: "fill-sec/55 stroke-sec [stroke-width:0.7]" },
  { layer: "pillow", cls: "fill-surface stroke-fg-3 [stroke-width:0.5]" },
  { layer: "wall", cls: "fill-none stroke-fg [stroke-width:2.4] [stroke-linejoin:miter]" },
  { layer: "window", cls: "fill-none stroke-surface [stroke-width:1.4]", from: 1 },
  { layer: "door", cls: `fill-none stroke-fg-3 ${THIN}`, from: 2 },
  { layer: "tentDoor", cls: "fill-none stroke-or-800 dark:stroke-or-200 [stroke-width:2.6]", from: 1 },
  { layer: "cabin", cls: "fill-blue-600/35 stroke-blue-700 dark:fill-blue-400/40 dark:stroke-blue-300 [stroke-width:1]" },
  { layer: "cabinLater", cls: "fill-blue-600/10 stroke-blue-700/70 dark:fill-blue-400/10 dark:stroke-blue-300/70 [stroke-width:1] [stroke-dasharray:3_2]" },
  { layer: "cabinLine", cls: `fill-none stroke-blue-700/70 dark:stroke-blue-300/70 ${THIN}`, from: 1 },
  { layer: "tank", cls: "fill-blue-500/25 stroke-blue-700 dark:stroke-blue-300 [stroke-width:1.1]" },
  { layer: "tap", cls: "fill-blue-700 dark:fill-blue-300" },
  { layer: "common", cls: "fill-serie-4/15 stroke-serie-4 [stroke-width:1.2]" },
  { layer: "commonLine", cls: `fill-none stroke-serie-4/60 ${THIN}`, from: 1 },
  { layer: "parking", cls: "fill-line-strong/50 stroke-line-strong [stroke-width:1]" },
  { layer: "parkingLine", cls: `fill-none stroke-surface ${THIN}`, from: 1 },
  { layer: "vehicle", cls: "fill-surface stroke-fg-3 [stroke-width:0.8]", from: 1 },
  { layer: "mast", cls: "fill-amber-400 stroke-amber-700 dark:stroke-amber-200 [stroke-width:1]" },
];

const USED: Record<Reading, string> = { model: "fill-sec/20", occupancy: "fill-sec/75", services: "hidden" };

export const PlanInk = memo(function PlanInk({ inks, tier, reading = "model" }: { inks: Inks; tier: Tier; reading?: Reading }) {
  return (
    <>
      {INK.map(({ layer, cls, from = 0 }) => {
        const d = inks[layer];
        if (!d || tier < from) return null;
        return <path key={layer} d={d} vectorEffect="non-scaling-stroke" className={layer === "used" ? USED[reading] : cls} />;
      })}
    </>
  );
});

/** Le pictogramme d'un service, dans son emprise. Il reste droit quand le bâtiment tourne. */
export function ServiceGlyph({ unit, turned = 0 }: { unit: Pick<ServiceUnit, "kind" | "x" | "z" | "w" | "d" | "rot">; /** Rotation du parent, en degrés, à défaire. */ turned?: number }) {
  if (unit.kind === "toilets" || unit.kind === "water" || unit.kind === "parking" || unit.kind === "lighting") return null;
  const e = extent(unit);
  const size = Math.min(e.w, e.d) * 0.62;
  return (
    <g transform={`translate(${unit.x} ${unit.z}) rotate(${-turned}) scale(${size / 24}) translate(-12 -12)`}>
      <circle cx={12} cy={12} r={14} className="fill-surface/90" />
      <path d={SERVICE_ICON[unit.kind]} className="fill-none stroke-serie-4 [stroke-linecap:round] [stroke-linejoin:round]" strokeWidth={1.9} />
    </g>
  );
}
