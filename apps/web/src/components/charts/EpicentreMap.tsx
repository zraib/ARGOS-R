"use client";

// ============================================================================
// IRIS — carte des épicentres, et la portée du séisme ouvert
//
// Le contour du pays, un point par séisme (taille et couleur : l'effet estimé),
// et, autour de celui qu'on lit, les cercles où l'intensité estimée atteint un
// seuil. La carte se cadre alors sur ces cercles. Le panneau donne la liste.
// ============================================================================

import { useState, type PointerEvent } from "react";
import { MOROCCO_POLY } from "@/lib/map/morocco";
import { TOWNS } from "@/lib/map/towns";
import { placeLabels } from "@/lib/charts/labels";
import { boundsOf, projector, type LngLat } from "@/lib/charts/project";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import type { ScatterPoint } from "@/components/charts/TimeScatter";
import { useWidth } from "@/components/charts/useWidth";

export interface Ring {
  km: number;
  color: string;
  label: string;
}

const KM_PER_DEG = 111.2;
/** Une carte cadrée sur un séisme montre au moins cette distance autour de lui. */
const NEAR_KM = 180;

export function EpicentreMap({ label, points, selected, onOpen, height = 320 }: {
  label: string;
  points: readonly (ScatterPoint & { ll: LngLat })[];
  /** Le séisme ouvert et ses cercles, du plus large au plus étroit. */
  selected: { id: string; ll: LngLat; rings: readonly Ring[] } | null;
  onOpen?: (id: string) => void;
  height?: number;
}) {
  const [ref, W] = useWidth<HTMLDivElement>(420);
  const [hover, setHover] = useState<string | null>(null);
  const reach = selected ? Math.max(0, ...selected.rings.map((r) => r.km)) : 0;
  const close = selected !== null && reach > 0;
  const half = (Math.max(NEAR_KM, reach * 1.15) / KM_PER_DEG) * 2;
  const country = boundsOf([...MOROCCO_POLY, ...points.map((p) => p.ll)], 0.02)!;
  const { at, pxPerDeg } = projector(close ? boundsOf([selected.ll], 0, half)! : country, W, height);
  const outline = MOROCCO_POLY.map((p) => at(p)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const inside = (p: { x: number; y: number }) => p.x > 4 && p.x < W - 4 && p.y > 4 && p.y < height - 4;
  const marks = [...points].sort((a, b) => b.r - a.r).map((p) => ({ p, ...at(p.ll) })).filter(inside);
  const towns = placeLabels(
    TOWNS.filter((t) => close || t.major).map((t) => ({ name: t.name, sea: t.sea, ...at(t.ll) })).filter(inside),
    marks.map((m) => ({ x: m.x, y: m.y, r: m.p.r })),
    W,
    height,
    [],
  );
  const cur = marks.find((m) => m.p.id === hover);
  const center = selected && at(selected.ll);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best: { id: string; d: number } | null = null;
    for (const m of marks) {
      const d = Math.max(0, Math.hypot(m.x - px, m.y - py) - m.p.r);
      if (d < 12 && (!best || d <= best.d)) best = { id: m.p.id, d };
    }
    setHover(best?.id ?? null);
  };

  return (
    <div className="flex flex-col gap-2">
      <div ref={ref} dir="ltr" className="relative overflow-hidden rounded-lg bg-surface-2" style={{ height }}>
        <svg width={W} height={height} className={`absolute inset-0 ${cur && onOpen ? "cursor-pointer" : ""}`} role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)} onClick={() => cur && onOpen?.(cur.p.id)}>
          <polygon points={outline} className="fill-surface stroke-line-strong" strokeLinejoin="round" />
          {center && selected.rings.map((r) => r.km > 0 && (
            <circle key={r.label} cx={center.x} cy={center.y} r={(r.km / KM_PER_DEG) * pxPerDeg} fill={r.color} fillOpacity={0.14} stroke={r.color} strokeWidth={1.5} />
          ))}
          {towns.map((v) => <circle key={v.name} cx={v.x} cy={v.y} r={1.5} className="fill-fg-3" />)}
          {marks.map(({ p, x, y }) => {
            const on = p.id === hover || p.id === selected?.id;
            return <circle key={p.id} cx={x} cy={y} r={p.r} fill={p.color} fillOpacity={on ? 0.95 : 0.65} strokeWidth={on ? 2 : 1} className={on ? "stroke-fg" : "stroke-surface"} />;
          })}
          {towns.map((v) => (
            <g key={v.name} className="pointer-events-none">
              {v.tie && <line x1={v.x} y1={v.y} x2={v.tie.x} y2={v.tie.y} strokeWidth={1} className="stroke-fg-3" />}
              <text x={(v.box.x0 + v.box.x1) / 2} y={v.box.y1 - 2} textAnchor="middle" fontSize={11} strokeWidth={3} paintOrder="stroke" className="fill-fg-2 stroke-surface">{v.name}</text>
            </g>
          ))}
        </svg>
        {cur && (
          <ChartTip x={cur.x} y={Math.min(cur.y, height - 110)} width={W}>
            <span dir="auto" className="mb-1 block font-semibold">{cur.p.label}</span>
            {cur.p.facts.map((k) => <TipRow key={k.label} label={k.label} value={k.value} />)}
          </ChartTip>
        )}
      </div>
      {close && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-fg-3">
          {selected.rings.filter((r) => r.km > 0).map((r) => (
            <li key={r.label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-[1.5px]" style={{ borderColor: r.color }} aria-hidden />
              {r.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
