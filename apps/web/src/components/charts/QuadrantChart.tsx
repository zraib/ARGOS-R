"use client";

// ============================================================================
// IRIS — nuage à deux seuils : chaque point est une entité
//
// Deux mesures en axes, l'importance en AIRE de bulle, l'état en couleur. Les
// deux seuils découpent le plan : la zone qui demande une décision est teintée
// et nommée sous le tracé, avec les couleurs. Les entités à regarder d'abord portent leur nom ; les autres le
// disent au survol, et le tableau les liste toutes, avec un lien par ligne.
// ============================================================================

import { useMemo, useState, type PointerEvent } from "react";
import { axisFloor, axisTicks } from "@/lib/charts/scale";
import { bubbleRadius } from "@/lib/charts/project";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import { useWidth } from "@/components/charts/useWidth";

export interface QuadrantPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  size: number;
  color: string;
  /** Le nom est écrit à côté de la bulle, si la place le permet. */
  named?: boolean;
  /** Lignes de l'infobulle, sous les deux mesures. */
  facts?: readonly { label: string; value: string }[];
}

const PAD = { top: 26, right: 20, bottom: 40, left: 46 };

export function QuadrantChart({
  label,
  points,
  xLabel,
  yLabel,
  xMax = 100,
  yMax = 100,
  xCut,
  yCut,
  zone,
  legend,
  formatX,
  formatY,
  onOpen,
  height = 300,
}: {
  label: string;
  points: readonly QuadrantPoint[];
  xLabel: string;
  yLabel: string;
  xMax?: number;
  yMax?: number;
  xCut: number;
  yCut: number;
  /** La zone teintée : ses côtés par rapport aux deux seuils, sa couleur et son nom. */
  zone: { x: "above" | "below"; y: "above" | "below"; color: string; label: string };
  /** Ce que dit la couleur d'une bulle. */
  legend: readonly { label: string; color: string }[];
  formatX: (v: number) => string;
  formatY: (v: number) => string;
  onOpen?: (id: string) => void;
  height?: number;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const innerW = Math.max(40, W - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  // Un nuage compare des positions, pas des longueurs : ses axes serrent les valeurs au lieu de partir de zéro.
  const xMin = axisFloor([xCut, ...points.map((p) => p.x)], xMax / 5);
  const yMin = axisFloor([yCut, ...points.map((p) => p.y)], yMax / 5);
  const part = (v: number, lo: number, hi: number) => (Math.max(lo, Math.min(v, hi)) - lo) / Math.max(1e-6, hi - lo);
  const x = (v: number) => PAD.left + part(v, xMin, xMax) * innerW;
  const y = (v: number) => PAD.top + innerH - part(v, yMin, yMax) * innerH;
  const maxSize = Math.max(1, ...points.map((p) => p.size));
  const rMax = Math.min(22, Math.max(10, W / 34));
  // Les grandes bulles dessous : une petite reste atteignable.
  const marks = [...points].sort((a, b) => b.size - a.size).map((p) => ({ p, cx: x(p.x), cy: y(p.y), r: bubbleRadius(p.size, maxSize, 4, rMax) }));

  const names = useMemo(() => {
    const placed: { x0: number; x1: number; y: number }[] = [];
    const out: { id: string; x: number; y: number; end: boolean; text: string }[] = [];
    for (const m of marks.filter((k) => k.p.named)) {
      const text = m.p.label.length > 24 ? `${m.p.label.slice(0, 23)}…` : m.p.label;
      const w = text.length * 6.1;
      // À droite de la bulle, sinon à gauche ; un nom qui couvrirait une autre bulle ou un autre nom se tait.
      const sides = [
        { end: false, x0: m.cx + m.r + 5 },
        { end: true, x0: m.cx - m.r - 5 - w },
      ];
      const free = sides.find(
        ({ x0 }) =>
          x0 >= PAD.left &&
          x0 + w <= W - 4 &&
          !placed.some((b) => Math.abs(b.y - m.cy) < 13 && b.x0 < x0 + w && x0 < b.x1) &&
          !marks.some((o) => o !== m && Math.abs(o.cy - m.cy) < o.r + 6 && o.cx + o.r > x0 && o.cx - o.r < x0 + w),
      );
      if (!free) continue;
      placed.push({ x0: free.x0, x1: free.x0 + w, y: m.cy });
      out.push({ id: m.p.id, x: free.end ? m.cx - m.r - 5 : free.x0, y: m.cy + 4, end: free.end, text });
    }
    return out;
    // Les positions découlent des points et de la largeur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, W, height]);

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best: { id: string; d: number } | null = null;
    for (const m of marks) {
      const d = Math.max(0, Math.hypot(m.cx - px, m.cy - py) - m.r);
      if (d < 14 && (!best || d <= best.d)) best = { id: m.p.id, d };
    }
    return best?.id ?? null;
  };
  const cur = marks.find((m) => m.p.id === hover);
  const zx = zone.x === "above" ? [x(xCut), PAD.left + innerW] : [PAD.left, x(xCut)];
  const zy = zone.y === "above" ? [PAD.top, y(yCut)] : [y(yCut), PAD.top + innerH];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div ref={ref} dir="ltr" className="relative" style={{ height }}>
        <svg
          width={W}
          height={height}
          className={`absolute inset-0 ${hover && onOpen ? "cursor-pointer" : ""}`}
          role="img"
          aria-label={label}
          onPointerMove={(e) => setHover(nearest(e))}
          onPointerLeave={() => setHover(null)}
          onClick={() => hover && onOpen?.(hover)}
        >
          <rect x={zx[0]} y={zy[0]} width={Math.max(0, zx[1] - zx[0])} height={Math.max(0, zy[1] - zy[0])} fill={zone.color} fillOpacity={0.12} stroke={zone.color} strokeOpacity={0.35} strokeDasharray="3 3" />
          {axisTicks(yMax).filter((v) => v >= yMin && v <= yMax).map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className="stroke-line" />
              <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className="fill-fg-3 tabular-nums">{formatY(v)}</text>
            </g>
          ))}
          {axisTicks(xMax).filter((v) => v >= xMin && v <= xMax).map((v) => (
            <text key={v} x={x(v)} y={PAD.top + innerH + 15} textAnchor="middle" fontSize={11} className="fill-fg-3 tabular-nums">{formatX(v)}</text>
          ))}
          <line x1={x(xCut)} x2={x(xCut)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-fg-3" strokeDasharray="2 4" />
          <line x1={PAD.left} x2={PAD.left + innerW} y1={y(yCut)} y2={y(yCut)} className="stroke-fg-3" strokeDasharray="2 4" />
          <text x={PAD.left + innerW} y={height - 6} textAnchor="end" fontSize={11} className="fill-fg-2">{xLabel} →</text>
          <text x={PAD.left} y={12} fontSize={11} className="fill-fg-2">↑ {yLabel}</text>
          {marks.map(({ p, cx, cy, r }) => (
            <circle key={p.id} cx={cx} cy={cy} r={r} fill={p.color} fillOpacity={hover === null || hover === p.id ? 0.78 : 0.3} strokeWidth={hover === p.id ? 2 : 1.5} className={hover === p.id ? "stroke-fg" : "stroke-surface"} />
          ))}
          {names.map((k) => (
            <text key={k.id} x={k.x} y={k.y} textAnchor={k.end ? "end" : "start"} fontSize={11} strokeWidth={3} paintOrder="stroke" className="fill-fg stroke-surface">{k.text}</text>
          ))}
        </svg>
        {cur && (
          <ChartTip x={cur.cx} y={Math.min(cur.cy, height - 110)} width={W}>
            <span dir="auto" className="mb-1 block font-semibold">{cur.p.label}</span>
            <TipRow label={yLabel} value={formatY(cur.p.y)} />
            <TipRow label={xLabel} value={formatX(cur.p.x)} />
            {cur.p.facts?.map((k) => <TipRow key={k.label} label={k.label} value={k.value} />)}
          </ChartTip>
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
        {legend.map((k) => (
          <li key={k.label} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: k.color }} />
            {k.label}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <svg width={14} height={12} aria-hidden>
            <rect x={0.5} y={0.5} width={13} height={11} fill={zone.color} fillOpacity={0.12} stroke={zone.color} strokeOpacity={0.6} strokeDasharray="3 2" />
          </svg>
          {zone.label}
        </li>
      </ul>
    </div>
  );
}
