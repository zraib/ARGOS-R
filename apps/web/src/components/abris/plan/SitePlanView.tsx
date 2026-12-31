"use client";

// ============================================================================
// IRIS — le plan 2D d'un abri, sur sa fiche (ADR 0054)
//
// Le même site que la vue 3D, vu de dessus et coté : on y mesure, on y lit les
// repères, on approche jusqu'aux lits. Un clic désigne une tente ou une salle,
// comme sur la maquette.
// ============================================================================

import { memo, type ReactNode, type Ref, useMemo } from "react";
import { declutter, drawBeds, drawPlan, outline, placeAt, type Inks, type Rect, type ServiceKind, type SitePlan } from "@/lib/maquette";
import type { Reading } from "@/components/abris/maquette/scene";
import type { StageLabel } from "@/components/abris/maquette/ShelterStage";
import { PlanInk, ServiceGlyph } from "./PlanInk";
import { PlanSurface, type PlanHandle, type PlanView } from "./PlanSurface";

const inView = (r: Rect, b: PlanView["box"], slack: number) => r.x > b.x0 - slack && r.x < b.x1 + slack && r.z > b.z0 - slack && r.z < b.z1 + slack;

/** Les lits de ce qu'on voit, par carreaux de vingt mètres : déplacer la feuille ne les recalcule pas à chaque pas. */
function useNearBeds(plan: SitePlan, level: number, view: PlanView): Inks | null {
  const on = view.tier >= 3;
  const tile = 20;
  const [x0, x1, z0, z1] = on ? [Math.floor(view.box.x0 / tile), Math.ceil(view.box.x1 / tile), Math.floor(view.box.z0 / tile), Math.ceil(view.box.z1 / tile)] : [0, 0, 0, 0];
  return useMemo(() => {
    if (!on) return null;
    const box = { x0: x0 * tile, x1: x1 * tile, z0: z0 * tile, z1: z1 * tile };
    return drawBeds({ places: plan.places.filter((p) => inView(p, box, 8)) }, level);
  }, [on, plan, level, x0, x1, z0, z1]);
}

const Glyphs = memo(function Glyphs({ plan }: { plan: SitePlan }) {
  return (
    <>
      {plan.services.map((s, i) => (
        <ServiceGlyph key={i} unit={s} />
      ))}
    </>
  );
});

function Sheet({ plan, inks, reading, level, selected, labels, view }: { plan: SitePlan; inks: Inks; reading: Reading; level: number; selected: string | null; labels: readonly StageLabel[]; view: PlanView }) {
  const { k, tier, box } = view;
  const px = 1 / k;
  const beds = useNearBeds(plan, level, view);
  const place = selected ? plan.places.find((p) => p.code === selected && (p.kind === "tent" || p.level === level)) : undefined;
  const missing = Object.keys(plan.missing) as ServiceKind[];
  // Les repères : au milieu d'un logement, sous un service dont le pictogramme occupe déjà l'emprise, sans se recouvrir.
  const size = 11.5;
  const words = labels.map((l) => ({ ...l, z: l.icon && l.foot !== undefined && l.foot > l.z ? l.foot + 13 * px : l.z + 4 * px, words: l.figure ? `${l.text}  ${l.figure}` : l.text }));
  const kept = declutter(words.map((l) => ({ id: l.id, x: l.x * k, y: l.z * k, w: l.words.length * size * 0.56, h: size * 1.5, weight: l.weight, shown: inView({ x: l.x, z: l.z, w: 0, d: 0 }, box, 0) })), 2);
  const codes = k >= 13 ? plan.places.filter((p) => (p.kind === "tent" || p.level === level) && inView(p, box, 2)) : [];
  return (
    <>
      <PlanInk inks={inks} tier={tier} reading={reading} />
      {beds && reading !== "services" && <PlanInk inks={beds} tier={tier} reading={reading} />}
      <Glyphs plan={plan} />
      {reading !== "occupancy" &&
        plan.services.filter((s) => missing.includes(s.kind)).map((s, i) => <path key={i} d={outline(s, 0.8)} vectorEffect="non-scaling-stroke" className="fill-none stroke-amber-500 [stroke-width:2.5]" />)}
      {place && <path d={outline(place, 0.25)} vectorEffect="non-scaling-stroke" className="fill-sec/15 stroke-sec [stroke-width:3]" />}
      {codes.map((p) => (
        <text key={p.code} x={p.x} y={p.z + 3.5 * px} fontSize={10 * px} strokeWidth={3.5 * px} textAnchor="middle" className="fill-fg stroke-surface font-mono font-semibold [paint-order:stroke] [stroke-linejoin:round]">
          {p.code}
        </text>
      ))}
      {words
        .filter((l) => kept.has(l.id))
        .map((l) => (
          <text key={l.id} x={l.x} y={l.z} fontSize={size * px} strokeWidth={4 * px} textAnchor="middle" className={`stroke-surface font-semibold [paint-order:stroke] [stroke-linejoin:round] [unicode-bidi:plaintext] ${l.missing ? "fill-amber-800 dark:fill-amber-300" : "fill-fg"}`}>
            {l.words}
          </text>
        ))}
    </>
  );
}

export function SitePlanView({
  plan,
  reading,
  level,
  selected,
  onPick,
  labels,
  description,
  own,
  handleRef,
  className,
  children,
}: {
  plan: SitePlan;
  reading: Reading;
  level: number;
  selected: string | null;
  onPick: (code: string | null) => void;
  labels: readonly StageLabel[];
  description: string;
  own?: boolean;
  handleRef?: Ref<PlanHandle>;
  className?: string;
  children?: ReactNode;
}) {
  const inks = useMemo(() => drawPlan(plan, level), [plan, level]);
  return (
    <PlanSurface
      site={plan.site}
      gateX={plan.gateX}
      description={description}
      own={own}
      handleRef={handleRef}
      className={className}
      over={children}
      onTap={(p, _e, k) => onPick(placeAt(plan, p.x, p.z, level, 4 / k)?.code ?? null)}
      onHover={(p, k) => (placeAt(plan, p.x, p.z, level, 2 / k) ? "pointer" : null)}
    >
      {(view) => <Sheet plan={plan} inks={inks} reading={reading} level={level} selected={selected} labels={labels} view={view} />}
    </PlanSurface>
  );
}
