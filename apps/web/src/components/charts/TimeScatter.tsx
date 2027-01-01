"use client";

// ============================================================================
// IRIS — nuage dans le temps : quand, de quelle force, avec quel effet
//
// Un point par événement : l'heure en abscisse, sa force en ordonnée, et un
// effet (ressenti, pertes) par la taille et la couleur. Le temps va de gauche à
// droite dans toutes les langues. Le tableau du panneau donne la liste ; un
// clic ouvre l'événement.
// ============================================================================

import { useState, type PointerEvent } from "react";
import { monthTicks, timeTicks } from "@/lib/charts/scale";
import { useFormat } from "@/lib/i18n/useFormat";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import { useWidth } from "@/components/charts/useWidth";

export interface ScatterPoint {
  id: string;
  t: number;
  v: number;
  /** Rayon, en pixels. */
  r: number;
  color: string;
  label: string;
  facts: readonly { label: string; value: string }[];
}

/** Au-delà de deux mois, l'axe se lit en mois. */
const MONTHS_FROM = 62 * 86_400_000;
const PAD = { top: 12, right: 12, bottom: 24, left: 30 };

export function TimeScatter({ label, from, to, points, floor, top, format, selected, onOpen, height = 240 }: {
  label: string;
  from: number;
  to: number;
  points: readonly ScatterPoint[];
  /** Bornes entières de l'axe des forces. */
  floor: number;
  top: number;
  format: (v: number) => string;
  /** L'événement ouvert à côté : cerné. */
  selected?: string | null;
  onOpen?: (id: string) => void;
  height?: number;
}) {
  const f = useFormat();
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  const innerW = Math.max(40, W - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + ((t - from) / Math.max(1, to - from)) * innerW;
  const y = (v: number) => PAD.top + innerH - ((Math.min(top, Math.max(floor, v)) - floor) / Math.max(1, top - floor)) * innerH;
  const ticks = Array.from({ length: top - floor + 1 }, (_, i) => floor + i);
  const room = Math.max(2, Math.floor(innerW / 72));
  const axis =
    to - from > MONTHS_FROM
      ? monthTicks(from, to, room).map((t) => ({ t, text: f.month(t) }))
      : timeTicks(from, to, room).map(({ t, day }) => ({ t, text: day ? f.dayShort(t) : f.time(t) }));
  // Les plus gros d'abord : un petit point reste atteignable par-dessus.
  const marks = [...points].sort((a, b) => b.r - a.r).map((p) => ({ p, x: x(p.t), y: y(p.v) }));
  const cur = marks.find((m) => m.p.id === hover);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best: { id: string; d: number } | null = null;
    for (const m of marks) {
      const d = Math.max(0, Math.hypot(m.x - px, m.y - py) - m.p.r);
      if (d < 14 && (!best || d <= best.d)) best = { id: m.p.id, d };
    }
    setHover(best?.id ?? null);
  };

  return (
    <div ref={ref} dir="ltr" className="relative" style={{ height }}>
      <svg
        width={W}
        height={height}
        className={`absolute inset-0 touch-pan-y ${cur && onOpen ? "cursor-pointer" : ""}`}
        role="img"
        aria-label={label}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
        onClick={() => cur && onOpen?.(cur.p.id)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className={v === floor ? "stroke-line-strong" : "stroke-line"} />
            <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className="fill-fg-3 tabular-nums">{format(v)}</text>
          </g>
        ))}
        {axis.map(({ t, text }) => (
          <text key={t} x={x(t)} y={height - 7} textAnchor={x(t) > W - 26 ? "end" : "middle"} fontSize={11} className="fill-fg-3 tabular-nums">{text}</text>
        ))}
        {marks.map((m) => {
          const on = m.p.id === hover || m.p.id === selected;
          return <circle key={m.p.id} cx={m.x} cy={m.y} r={m.p.r} fill={m.p.color} fillOpacity={hover && !on ? 0.35 : 0.8} strokeWidth={on ? 2 : 1} className={on ? "stroke-fg" : "stroke-surface"} />;
        })}
      </svg>
      {cur && (
        <ChartTip x={cur.x} y={Math.min(cur.y, height - 110)} width={W}>
          <span dir="auto" className="mb-1 block font-semibold">{cur.p.label}</span>
          {cur.p.facts.map((k) => <TipRow key={k.label} label={k.label} value={k.value} />)}
        </ChartTip>
      )}
    </div>
  );
}
