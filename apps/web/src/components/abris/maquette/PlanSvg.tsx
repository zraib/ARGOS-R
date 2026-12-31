"use client";

// ============================================================================
// IRIS — le plan d'un abri sous sa maquette (ADR 0038)
//
// Le même plan de site que la scène 3D, dessiné de dessus. Il tient la place
// pendant que la scène se construit, et la remplace sur un poste sans WebGL,
// là où il n'y a pas la place d'un vrai plan (`SitePlanView`) : l'aperçu
// d'une fenêtre de création.
// ============================================================================

import { memo, useMemo } from "react";
import { PlanInk, ServiceGlyph, tierOf } from "@/components/abris/plan/PlanInk";
import { declutter, drawPlan, outline, placeAt, type SitePlan } from "@/lib/maquette";
import type { Reading } from "./scene";
import type { StageLabel } from "./ShelterStage";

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
  const inks = useMemo(() => drawPlan(plan, level), [plan, level]);
  const place = selected ? plan.places.find((p) => p.code === selected) : undefined;
  // Le corps des noms suit la largeur du site ; ceux qui se recouvriraient ne s'écrivent pas.
  const size = Math.max(w, d) * 0.021;
  const words = (labels ?? []).map((l) => ({ ...l, words: l.figure ? `${l.text} ${l.figure}` : l.text }));
  const kept = declutter(words.map((l) => ({ id: l.id, x: l.x, y: l.z, w: l.words.length * size * 0.56, h: size * 1.3, weight: l.weight, shown: true })), size * 0.15);
  return (
    <svg
      viewBox={`${-w / 2} ${-d / 2} ${w} ${d}`}
      preserveAspectRatio="xMidYMid meet"
      className={`h-full w-full ${onPick ? "cursor-pointer" : ""} ${className}`}
      aria-hidden
      onClick={
        onPick &&
        ((e) => {
          const m = e.currentTarget.getScreenCTM()?.inverse();
          if (!m) return;
          const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
          const hit = placeAt(plan, at.x, at.y, level, 0.5);
          if (hit) onPick(hit.code);
        })
      }
    >
      <rect x={-plan.site.w / 2} y={-plan.site.d / 2} width={plan.site.w} height={plan.site.d} className="fill-surface stroke-fg-3 [stroke-dasharray:7_3] [stroke-width:1.2]" vectorEffect="non-scaling-stroke" />
      <PlanInk inks={inks} tier={tierOf(640 / Math.max(w, d))} reading={reading} />
      {plan.services.map((s, i) => (
        <ServiceGlyph key={i} unit={s} />
      ))}
      {plan.services.map((s, i) => (plan.missing[s.kind] ? <path key={i} d={outline(s, 0.8)} vectorEffect="non-scaling-stroke" className="fill-none stroke-amber-500 [stroke-width:2]" /> : null))}
      {place && <path d={outline(place, 0.25)} vectorEffect="non-scaling-stroke" className="fill-sec/15 stroke-sec [stroke-width:3]" />}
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
