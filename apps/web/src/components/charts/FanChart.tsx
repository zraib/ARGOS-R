"use client";

// ============================================================================
// IRIS — une courbe mesurée, puis là où elle va
//
// À gauche les relevés, à droite la projection en tirets dans sa fourchette,
// sous le trait de la capacité. L'instant présent et l'heure de saturation sont
// marqués. L'axe part de zéro : la place qui reste se voit.
// ============================================================================

import { useState, type PointerEvent } from "react";
import { linePath, nearestIndex, rangeTicks, timeTicks } from "@/lib/charts/scale";
import { useFormat } from "@/lib/i18n/useFormat";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import { SERIE } from "@/components/charts/palette";
import { useWidth } from "@/components/charts/useWidth";

export interface FanPoint {
  t: number;
  value: number;
  low?: number;
  high?: number;
}

const PAD = { top: 16, right: 12, bottom: 24, left: 48 };

export function FanChart({ label, past, ahead, total, fullAt, words, height = 190 }: {
  label: string;
  past: readonly FanPoint[];
  ahead: readonly FanPoint[];
  total: number;
  /** L'heure où la capacité serait pleine. */
  fullAt: number | null;
  words: { total: string; now: string; used: string; range: string };
  height?: number;
}) {
  const f = useFormat();
  const [ref, W] = useWidth<HTMLDivElement>(420);
  const [at, setAt] = useState<number | null>(null);
  const all = [...past, ...ahead];
  const from = all[0]?.t ?? 0;
  const to = all[all.length - 1]?.t ?? 1;
  const now = past[past.length - 1];
  const innerW = Math.max(40, W - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const hi = Math.max(1, total * 1.06, ...past.map((p) => p.value * 1.03));
  const x = (t: number) => PAD.left + ((t - from) / Math.max(1, to - from)) * innerW;
  const y = (v: number) => PAD.top + innerH - (Math.min(v, hi) / hi) * innerH;
  const fan = now ? [{ ...now, low: now.value, high: now.value }, ...ahead] : ahead;
  const range = fan.length > 1 ? `${linePath(fan.map((p) => ({ x: x(p.t), y: y(p.high ?? p.value) })))}${[...fan].reverse().map((p) => `L${x(p.t).toFixed(1)},${y(p.low ?? p.value).toFixed(1)}`).join("")}Z` : "";
  const cur = at === null ? null : all[at];

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(nearestIndex(all.map((p) => p.t), from + ((px - PAD.left) / innerW) * (to - from)));
  };

  return (
    <div ref={ref} dir="ltr" className="relative" style={{ height }}>
      <svg width={W} height={height} className="absolute inset-0 touch-pan-y" role="img" aria-label={label} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setAt(null)}>
        {rangeTicks(0, hi, 3).map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-line"} />
            <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className="fill-fg-3 tabular-nums">{f.n(v)}</text>
          </g>
        ))}
        {timeTicks(from, to, Math.max(2, Math.floor(innerW / 72))).map(({ t, day }) => (
          <text key={t} x={x(t)} y={height - 7} textAnchor="middle" fontSize={11} className="fill-fg-3 tabular-nums">{day ? f.dayShort(t) : f.time(t)}</text>
        ))}
        <line x1={PAD.left} x2={PAD.left + innerW} y1={y(total)} y2={y(total)} stroke={SERIE.critique} strokeDasharray="2 4" />
        <text x={PAD.left + 4} y={y(total) - 4} fontSize={11} className="fill-fg-3">{words.total}</text>
        {range && <path d={range} fill={SERIE.section} fillOpacity={0.16} />}
        <path d={linePath(past.map((p) => ({ x: x(p.t), y: y(p.value) })))} fill="none" stroke={SERIE.section} strokeWidth={2} strokeLinejoin="round" />
        <path d={linePath(fan.map((p) => ({ x: x(p.t), y: y(p.value) })))} fill="none" stroke={SERIE.section} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
        {now && (
          <g>
            <line x1={x(now.t)} x2={x(now.t)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-fg-3" strokeDasharray="3 3" />
            <text x={x(now.t) + 5} y={PAD.top + innerH - 6} fontSize={11} className="fill-fg-3">{words.now}</text>
            <circle cx={x(now.t)} cy={y(now.value)} r={4} fill={SERIE.section} strokeWidth={2} className="stroke-surface" />
          </g>
        )}
        {fullAt !== null && <circle cx={x(Math.min(to, Math.max(from, fullAt)))} cy={y(total)} r={5} fill={SERIE.critique} strokeWidth={2} className="stroke-surface" />}
        {cur && <line x1={x(cur.t)} x2={x(cur.t)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-fg-2" />}
      </svg>
      {cur && (
        <ChartTip x={x(cur.t)} y={PAD.top} width={W}>
          <span className="mb-1 block font-semibold tabular-nums">{f.dayTime(cur.t)}</span>
          <TipRow color={SERIE.section} dash={cur.low !== undefined} label={words.used} value={`${f.n(cur.value)} (${f.pct(Math.round((100 * cur.value) / Math.max(1, total)))})`} />
          {cur.low !== undefined && cur.high !== undefined && <TipRow label={words.range} value={`${f.n(cur.low)} – ${f.n(cur.high)}`} />}
        </ChartTip>
      )}
    </div>
  );
}
