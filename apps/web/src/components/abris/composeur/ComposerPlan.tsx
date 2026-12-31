"use client";

// ============================================================================
// IRIS — la feuille du configurateur : poser, déplacer, tourner, allonger
//
// Tout se fait sur le plan, à la souris, au doigt ou au clavier. Un glissement
// montre son résultat pendant le geste et ne devient une étape de l'historique
// qu'au relâchement. Les composants s'accrochent à la grille et aux bords de
// leurs voisins ; la ligne d'alignement se montre.
//
// Ce qui ne va pas se voit à la forme autant qu'à la couleur : un contour
// tireté et une croix sur les composants qui se chevauchent ou qui dépassent.
// ============================================================================

import { memo, type KeyboardEvent, type Ref, useMemo, useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import {
  STRETCH,
  boxOf,
  boxOfParts,
  cachedPartPlan,
  degrees,
  drawBeds,
  drawPlan,
  isLodging,
  moveParts,
  partCodes,
  partRect,
  rotateParts,
  snapMove,
  stretchPart,
  toSite,
  type Box,
  type Guide,
  type Inks,
  type LayoutDraft,
  type PartPlan,
  type ShelterPart,
} from "@/lib/maquette";
import { PlanInk, ServiceGlyph, type Tier } from "@/components/abris/plan/PlanInk";
import { PlanSurface, type PlanGesture, type PlanHandle, type PlanPoint } from "@/components/abris/plan/PlanSurface";

const drawings = new WeakMap<PartPlan, { inks: Inks; beds: Inks | null }>();
function drawingOf(plan: PartPlan, beds: boolean): { inks: Inks; beds: Inks | null } {
  let d = drawings.get(plan);
  if (!d) drawings.set(plan, (d = { inks: drawPlan({ ...plan, tentModels: plan.tent ? [plan.tent] : [] }), beds: null }));
  if (beds) d.beds ??= drawBeds(plan);
  return d;
}

/** Une croix de saint André dans l'emprise : « pas ici », même sans la couleur. */
const cross = (w: number, d: number) => {
  const s = Math.min(w, d, 8) / 2;
  return `M${-s} ${-s}L${s} ${s}M${s} ${-s}L${-s} ${s}`;
};

const PartMark = memo(function PartMark({ part, tier, on, blocked, advised }: { part: ShelterPart; tier: Tier; on: boolean; blocked: boolean; advised: boolean }) {
  const plan = cachedPartPlan(part);
  const { inks, beds } = drawingOf(plan, tier >= 3);
  const [w, d] = [plan.w, plan.d];
  const frame = `M${-w / 2} ${-d / 2}h${w}v${d}h${-w}z`;
  return (
    <g transform={`translate(${part.x} ${part.z}) rotate(${-part.rot})`}>
      {on && <path d={frame} className="fill-sec/10" />}
      <PlanInk inks={inks} tier={tier} />
      {beds && tier >= 3 && <PlanInk inks={beds} tier={tier} />}
      {plan.services.map((s, i) => (
        <ServiceGlyph key={i} unit={s} turned={-part.rot} />
      ))}
      {advised && !blocked && <path d={frame} vectorEffect="non-scaling-stroke" className="fill-none stroke-amber-600 dark:stroke-amber-400 [stroke-dasharray:2_4] [stroke-width:2]" />}
      {blocked && (
        <>
          <path d={frame} vectorEffect="non-scaling-stroke" className="fill-red-600/10 stroke-red-600 dark:stroke-red-400 [stroke-dasharray:6_4] [stroke-width:2.2]" />
          <path d={cross(w, d)} vectorEffect="non-scaling-stroke" className="fill-none stroke-red-600 dark:stroke-red-400 [stroke-width:2.2]" />
        </>
      )}
      {on && <path d={frame} vectorEffect="non-scaling-stroke" className="fill-none stroke-sec [stroke-width:2.2]" />}
    </g>
  );
});

/** Le composant sous un point : le plus petit de ceux qui s'y trouvent, une voie en dernier. */
function partAt(layout: LayoutDraft, p: PlanPoint, slack: number): ShelterPart | null {
  let best: ShelterPart | null = null;
  let least = Infinity;
  for (const part of layout.parts) {
    const r = partRect(part);
    const [c, s] = [Math.cos(r.rot), Math.sin(r.rot)];
    const [dx, dz] = [p.x - r.x, p.z - r.z];
    // Un mât ou un arbre se prend sur une cible plus large que lui.
    if (Math.abs(dx * c - dz * s) > r.w / 2 + slack || Math.abs(dx * s + dz * c) > r.d / 2 + slack) continue;
    const size = r.w * r.d + (part.type === "road" ? 1e6 : 0);
    if (size < least) [best, least] = [part, size];
  }
  return best;
}

interface Handle {
  kind: "turn" | "stretch";
  side: 1 | -1;
  x: number;
  z: number;
}
/** Les poignées d'une sélection, à distance constante de l'écran. */
function handlesOf(chosen: readonly ShelterPart[], k: number): Handle[] {
  if (chosen.length === 0) return [];
  if (chosen.length > 1) {
    const b = boxOfParts(chosen) as Box;
    return [{ kind: "turn", side: 1, x: (b.x0 + b.x1) / 2, z: b.z0 - 26 / k }];
  }
  const r = partRect(chosen[0]);
  const out: Handle[] = [{ kind: "turn", side: 1, ...toSite(r, 0, -r.d / 2 - 26 / k) }];
  if (STRETCH[chosen[0].type]) for (const side of [-1, 1] as const) out.push({ kind: "stretch", side, ...toSite(r, side * (r.w / 2 + 13 / k), 0) });
  return out;
}

export interface Draft {
  layout: LayoutDraft;
  guides: readonly Guide[];
}

export function ComposerPlan({
  layout,
  guides,
  selection,
  blocked,
  advised,
  snap,
  multi,
  names,
  onSelect,
  onDraft,
  onCommit,
  onKey,
  handleRef,
  className,
}: {
  /** Le plan tel qu'on le voit, geste en cours compris. */
  layout: LayoutDraft;
  guides: readonly Guide[];
  selection: ReadonlySet<string>;
  blocked: ReadonlySet<string>;
  advised: ReadonlySet<string>;
  snap: boolean;
  /** Chaque appui ajoute à la sélection (au doigt, il n'y a pas de touche Maj). */
  multi: boolean;
  names: ReadonlyMap<string, string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  /** Le geste en cours, `null` quand il s'abandonne. */
  onDraft: (d: Draft | null) => void;
  onCommit: (layout: LayoutDraft) => void;
  onKey: (e: KeyboardEvent<HTMLDivElement>) => boolean;
  handleRef?: Ref<PlanHandle>;
  className?: string;
}) {
  const q = useModules().composeur;
  const { n } = useFormat();
  const [lasso, setLasso] = useState<Box | null>(null);
  const chosen = useMemo(() => layout.parts.filter((p) => selection.has(p.id)), [layout, selection]);
  // Les voies et les pelouses dessous, le reste dans l'ordre du plan.
  const ordered = useMemo(() => {
    const rank = (p: ShelterPart) => (p.type === "pitch" ? 0 : p.type === "road" ? 1 : p.type === "mast" || p.type === "tree" ? 3 : 2);
    return [...layout.parts].sort((a, b) => rank(a) - rank(b));
  }, [layout]);
  const codes = useMemo(() => partCodes(layout.parts), [layout.parts]);
  const places = useMemo(() => layout.parts.reduce((s, p) => s + cachedPartPlan(p).places.reduce((v, c) => v + c.beds, 0), 0), [layout.parts]);

  const grab = (p: PlanPoint, k: number, reach: number) => handlesOf(chosen, k).find((h) => Math.hypot(h.x - p.x, h.z - p.z) * k <= reach) ?? null;

  const gesture = (p: PlanPoint, e: { shiftKey: boolean; pointerType: string }, k: number): PlanGesture | null => {
    const base = layout;
    const touch = e.pointerType !== "mouse";
    let last: LayoutDraft | null = null;
    const show = (next: LayoutDraft, lines: readonly Guide[] = []) => {
      last = next;
      onDraft({ layout: next, guides: lines });
    };
    const close = { end: () => (last ? onCommit(last) : onDraft(null)), cancel: () => onDraft(null) };

    const h = grab(p, k, touch ? 24 : 13);
    if (h?.kind === "turn") {
      const b = boxOfParts(chosen) as Box;
      const centre = chosen.length === 1 ? { x: chosen[0].x, z: chosen[0].z } : { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
      // À l'écran, le nord est en haut et l'angle tourne comme celui de la 3D : sens inverse des aiguilles.
      const angle = (at: PlanPoint) => Math.atan2(-(at.z - centre.z), at.x - centre.x);
      const from = angle(p);
      return { ...close, move: (at) => show(rotateParts(base, selection, Math.round(degrees(angle(at) - from) / 15) * 15)) };
    }
    if (h?.kind === "stretch") {
      const part = chosen[0];
      const r = partRect(part);
      const grip = r.w / 2 + 13 / k;
      return {
        ...close,
        move: (at) => {
          const along = ((at.x - r.x) * Math.cos(r.rot) - (at.z - r.z) * Math.sin(r.rot)) * h.side;
          show(stretchPart(base, part.id, h.side, Math.max(0.5, r.w / 2 + along - (grip - r.w / 2))));
        },
      };
    }

    const hit = partAt(layout, p, (touch ? 10 : 4) / k);
    const adding = e.shiftKey || multi;
    if (!hit) {
      if (!adding) return null;
      // Un cadre tiré sur la feuille prend ce qu'il touche.
      const box = (at: PlanPoint): Box => ({ x0: Math.min(p.x, at.x), x1: Math.max(p.x, at.x), z0: Math.min(p.z, at.z), z1: Math.max(p.z, at.z) });
      return {
        move: (at) => setLasso(box(at)),
        end: (at) => {
          const b = box(at);
          setLasso(null);
          const inside = layout.parts.filter((v) => {
            const r = boxOf(partRect(v));
            return r.x0 < b.x1 && r.x1 > b.x0 && r.z0 < b.z1 && r.z1 > b.z0 && (v.type !== "road" || (r.x0 >= b.x0 && r.x1 <= b.x1 && r.z0 >= b.z0 && r.z1 <= b.z1));
          });
          onSelect(new Set([...selection, ...inside.map((v) => v.id)]));
        },
        cancel: () => setLasso(null),
      };
    }
    const ids = selection.has(hit.id) ? selection : new Set(adding ? [...selection, hit.id] : [hit.id]);
    const moving = boxOfParts(base.parts.filter((v) => ids.has(v.id))) as Box;
    const others = base.parts.filter((v) => !ids.has(v.id) && v.type !== "tree" && v.type !== "mast").map((v) => boxOf(partRect(v)));
    let started = false;
    return {
      ...close,
      move: (at, ev) => {
        if (!started && ids !== selection) onSelect(ids);
        started = true;
        const [dx, dz] = [at.x - p.x, at.z - p.z];
        const to = snap && !ev.altKey ? snapMove(moving, others, dx, dz, k >= 12 ? 0.5 : 1, Math.min(2, 7 / k)) : { dx, dz, guides: [] };
        show(moveParts(base, ids, to.dx, to.dz), to.guides);
      },
    };
  };

  const tap = (p: PlanPoint, e: { shiftKey: boolean; pointerType: string }, k: number) => {
    const touch = e.pointerType !== "mouse";
    if (grab(p, k, touch ? 24 : 13)) return;
    const hit = partAt(layout, p, (touch ? 10 : 4) / k);
    const adding = e.shiftKey || multi;
    if (!hit) return adding ? undefined : onSelect(new Set());
    if (!adding) return onSelect(new Set([hit.id]));
    const next = new Set(selection);
    if (!next.delete(hit.id)) next.add(hit.id);
    onSelect(next);
  };

  return (
    <PlanSurface
      own
      site={layout}
      gateX={layout.gateX}
      description={tpl(q.aria, { n: n(layout.parts.length), places: n(places) })}
      handleRef={handleRef}
      className={className}
      gesture={gesture}
      onTap={tap}
      onKey={onKey}
      onHover={(p, k) => {
        const h = grab(p, k, 13);
        return h ? (h.kind === "turn" ? "crosshair" : "ew-resize") : partAt(layout, p, 4 / k) ? "move" : null;
      }}
      over={
        layout.parts.length === 0 && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm text-fg-2">
            <span className="rounded-lg border border-dashed border-line-strong bg-surface/90 px-4 py-3">{q.empty}</span>
          </p>
        )
      }
    >
      {({ k, tier, box }) => {
        const px = 1 / k;
        return (
          <>
            {ordered.map((p) => (
              <PartMark key={p.id} part={p} tier={tier} on={selection.has(p.id)} blocked={blocked.has(p.id)} advised={advised.has(p.id)} />
            ))}
            {ordered.map((p) => {
              const r = partRect(p);
              const e = boxOf(r);
              const room = (e.x1 - e.x0) * k;
              // Un logement porte son repère ; le reste, son nom quand on l'a choisi.
              const word = selection.has(p.id) && chosen.length === 1 ? names.get(p.id) : codes.get(p.id);
              if (!word || (!selection.has(p.id) && (room < 22 || !isLodging(p.type)))) return null;
              if (e.x1 < box.x0 || e.x0 > box.x1 || e.z1 < box.z0 || e.z0 > box.z1) return null;
              const low = selection.has(p.id) && chosen.length === 1;
              return (
                <text
                  key={p.id}
                  x={p.x}
                  y={low ? e.z1 + 17 * px : p.z + 5 * px}
                  fontSize={(low ? 12 : 14) * px}
                  strokeWidth={4 * px}
                  textAnchor="middle"
                  className="fill-fg stroke-surface font-semibold [paint-order:stroke] [stroke-linejoin:round] [unicode-bidi:plaintext]"
                >
                  {word}
                </text>
              );
            })}
            {guides.map((g, i) => (
              <path
                key={i}
                d={g.axis === "x" ? `M${g.at} ${g.from - 12 * px}V${g.to + 12 * px}` : `M${g.from - 12 * px} ${g.at}H${g.to + 12 * px}`}
                vectorEffect="non-scaling-stroke"
                className="fill-none stroke-fuchsia-600 dark:stroke-fuchsia-400 [stroke-width:1.2]"
              />
            ))}
            {handlesOf(chosen, k).map((h) => {
              const from = h.kind === "turn" ? (chosen.length === 1 ? toSite(partRect(chosen[0]), 0, -partRect(chosen[0]).d / 2) : { x: h.x, z: h.z + 26 * px }) : null;
              return (
                <g key={`${h.kind}${h.side}`}>
                  {from && <path d={`M${from.x} ${from.z}L${h.x} ${h.z}`} vectorEffect="non-scaling-stroke" className="fill-none stroke-sec [stroke-width:1.4]" />}
                  <circle cx={h.x} cy={h.z} r={7.5 * px} vectorEffect="non-scaling-stroke" className="fill-surface stroke-sec [stroke-width:2.2]" />
                  {h.kind === "turn" ? (
                    <path d="M-3 1.4A3.3 3.3 0 1 1 0.6 3.2M-3 1.4l-1.2-2.2M-3 1.4l2.2-.9" transform={`translate(${h.x} ${h.z}) scale(${px})`} className="fill-none stroke-sec [stroke-width:1.4]" />
                  ) : (
                    <path d="M-3.2 0h6.4M-3.2 0l1.8-1.8M-3.2 0l1.8 1.8M3.2 0l-1.8-1.8M3.2 0l-1.8 1.8" transform={`translate(${h.x} ${h.z}) rotate(${-(chosen[0]?.rot ?? 0)}) scale(${px})`} className="fill-none stroke-sec [stroke-width:1.4]" />
                  )}
                </g>
              );
            })}
            {lasso && <rect x={lasso.x0} y={lasso.z0} width={lasso.x1 - lasso.x0} height={lasso.z1 - lasso.z0} vectorEffect="non-scaling-stroke" className="fill-sec/10 stroke-sec [stroke-dasharray:4_3] [stroke-width:1.4]" />}
          </>
        );
      }}
    </PlanSurface>
  );
}
