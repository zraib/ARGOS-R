"use client";

// ============================================================================
// IRIS — la maquette d'un abri, à plat (ADR 0038)
//
// Le même plan de site que la scène 3D, dessiné de dessus en SVG. Il tient la
// place pendant que la scène se construit, et la remplace sur un poste sans
// WebGL : on y lit les mêmes tentes, les mêmes services, la même occupation.
// ============================================================================

import { memo, useMemo } from "react";
import { declutter, type Rect, type ServiceKind, type SitePlan } from "@/lib/maquette";
import type { Reading } from "./scene";
import type { StageLabel } from "./ShelterStage";

/** Le trait et l'aplat d'un service, tirés des tokens. */
const SERVICE_CLASS: Record<ServiceKind, string> = {
  reception: "fill-sec/70",
  medical: "fill-sec/70",
  kitchen: "fill-sec/45",
  store: "fill-sec/45",
  water: "fill-blue-500/70",
  toilets: "fill-blue-700/60 dark:fill-blue-400/60",
  children: "fill-amber-500/50",
  parking: "fill-fg-3/40",
  lighting: "fill-amber-500",
};

/** Une rotation de three.js autour de y se lit à l'envers dans un repère où y descend. */
const turned = (r: Rect) => `translate(${r.x} ${r.z}) rotate(${(-(r.rot ?? 0) * 180) / Math.PI})`;

function Box({ r, className, inset = 0, title }: { r: Rect; className: string; inset?: number; title?: string }) {
  return (
    <rect transform={turned(r)} x={-r.w / 2 + inset} y={-r.d / 2 + inset} width={Math.max(0.1, r.w - 2 * inset)} height={Math.max(0.1, r.d - 2 * inset)} className={className}>
      {title && <title>{title}</title>}
    </rect>
  );
}

export const PlanSvg = memo(function PlanSvg({
  plan,
  reading,
  level,
  selected,
  labels,
  onPick,
  className = "",
}: {
  plan: SitePlan;
  reading: Reading;
  /** Le niveau montré. */
  level: number;
  selected: string | null;
  /** Les noms à écrire, quand le plan tient lieu de maquette. */
  labels?: readonly StageLabel[];
  onPick?: (code: string) => void;
  className?: string;
}) {
  const pad = 5;
  const [w, d] = [plan.site.w + 2 * pad, plan.site.d + 2 * pad];
  const cells = useMemo(() => plan.places.filter((p) => p.level === level), [plan, level]);
  const quiet = reading === "services";
  // Le corps des noms suit la largeur du site ; ceux qui se recouvriraient ne s'écrivent pas.
  const size = Math.max(w, d) * 0.021;
  const words = (labels ?? []).map((l) => ({ ...l, words: l.figure ? `${l.text} ${l.figure}` : l.text }));
  const kept = declutter(words.map((l) => ({ id: l.id, x: l.x, y: l.z, w: l.words.length * size * 0.56, h: size * 1.3, weight: l.weight, shown: true })), size * 0.15);
  return (
    <svg viewBox={`${-w / 2} ${-d / 2} ${w} ${d}`} preserveAspectRatio="xMidYMid meet" className={`h-full w-full ${className}`} aria-hidden>
      <rect x={-plan.site.w / 2} y={-plan.site.d / 2} width={plan.site.w} height={plan.site.d} rx={1.2} className="fill-surface stroke-line-strong" strokeWidth={0.5} strokeDasharray="2 1.2" />
      {plan.roads.map((r, i) => (
        <Box key={i} r={r} className="fill-surface-3" />
      ))}
      {plan.pitch && <Box r={plan.pitch} className="fill-emerald-500/20 stroke-emerald-600/40" />}
      {[...plan.wings, ...plan.halls].map((r, i) => (
        <Box key={i} r={r} className="fill-surface-2 stroke-line-strong [stroke-width:0.4]" />
      ))}
      {cells.map((p) => {
        const share = p.beds > 0 ? p.used / p.beds : 0;
        const on = p.code === selected;
        return (
          <g key={p.code} onClick={onPick ? () => onPick(p.code) : undefined} className={onPick ? "cursor-pointer" : undefined}>
            <Box r={p} inset={0.15} className={`fill-surface-3 [stroke-width:0.25] ${on ? "stroke-fg [stroke-width:1.1]" : "stroke-line-strong"}`} />
            {/* Le remplissage monte de la façade vers le fond, à la part des places prises. */}
            {share > 0 && !quiet && (
              <rect
                transform={turned(p)}
                x={-p.w / 2 + 0.35}
                width={Math.max(0.1, p.w - 0.7)}
                y={p.d / 2 - 0.35 - (p.d - 0.7) * share}
                height={(p.d - 0.7) * share}
                className={reading === "occupancy" ? "fill-sec" : "fill-sec/40"}
              />
            )}
          </g>
        );
      })}
      {plan.services.map((s, i) => (
        <Box key={i} r={s} className={`${SERVICE_CLASS[s.kind]} ${plan.missing[s.kind] ? "stroke-amber-500 [stroke-width:0.8]" : ""}`} />
      ))}
      {plan.masts.map((m, i) => (
        <circle key={i} cx={m.x} cy={m.z} r={0.6} className="fill-fg-3" />
      ))}
      {words
        .filter((l) => kept.has(l.id))
        .map((l) => (
          <text key={l.id} x={l.x} y={l.z} fontSize={size} textAnchor="middle" strokeWidth={size * 0.28} className="fill-fg stroke-surface font-medium [paint-order:stroke] [stroke-linejoin:round]">
            {l.words}
          </text>
        ))}
    </svg>
  );
});
