"use client";

// ============================================================================
// IRIS — courbes d'évolution (SVG, sans dépendance)
//
// Une à quatre séries de même unité sur un même axe qui part de zéro. Chaque
// courbe a sa couleur ET son trait, et sa dernière valeur est écrite à son
// extrémité : l'œil n'a pas à revenir à la légende. Les seuils et les
// incidents de la période sont tracés en retrait ; la légende dit combien il y
// en a, l'infobulle lesquels.
//
// Au survol, un réticule se cale sur le relevé le plus proche et dit toutes
// les valeurs de cet instant ; au clavier, les flèches le déplacent. Le temps
// va de gauche à droite dans toutes les langues, comme sur les autres courbes.
// ============================================================================

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { axisTicks, groupClose, linePath, nearestIndex, spreadLabels, timeTicks } from "@/lib/charts/scale";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import { useWidth } from "@/components/charts/useWidth";
import { useFormat } from "@/lib/i18n/useFormat";

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
  /** Tirets du trait (`stroke-dasharray`) ; absent, trait plein. */
  dash?: string;
  values: readonly (number | null)[];
}

export interface TrendMark {
  t: number;
  label: string;
}

export interface TrendThreshold {
  value: number;
  label: string;
  color: string;
}

const PAD = { top: 18, right: 52, bottom: 24, left: 44 };

export function TrendChart({
  label,
  times,
  series,
  format,
  max,
  thresholds = [],
  marks = [],
  marksLabel,
  height = 240,
}: {
  /** Ce que montre le graphique, pour un lecteur d'écran. */
  label: string;
  times: readonly number[];
  series: readonly TrendSeries[];
  format: (v: number) => string;
  /** Haut de l'axe (100 pour un pourcentage) ; sinon la plus grande valeur. */
  max?: number;
  thresholds?: readonly TrendThreshold[];
  marks?: readonly TrendMark[];
  /** Ce que portent les traits verticaux, avec leur nombre (« Incidents déclarés : 4 »). */
  marksLabel?: (n: number) => string;
  height?: number;
}) {
  const f = useFormat();
  const [ref, W] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const from = times[0] ?? 0;
  const to = times[times.length - 1] ?? 1;
  const innerW = Math.max(40, W - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const ticks = useMemo(() => axisTicks(max ?? Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0)))), [max, series]);
  const top = max ?? ticks[ticks.length - 1];
  const x = (t: number) => PAD.left + (to > from ? ((t - from) / (to - from)) * innerW : innerW);
  const y = (v: number) => PAD.top + innerH - (Math.min(v, top) / top) * innerH;

  const last = series.map((s) => s.values[s.values.length - 1] ?? null);
  const ends = spreadLabels(last.map((v) => (v === null ? -100 : y(v))), 13, PAD.top, PAD.top + innerH);
  const vus = marks.filter((k) => k.t >= from && k.t <= to);
  // Des incidents déclarés à peu d'heures d'écart se superposent : un seul trait les porte.
  const groups = groupClose(vus, (k) => x(k.t), 20);
  const cur = at === null || at >= times.length ? null : at;

  // Les incidents du trait le plus proche du réticule, dits dans l'infobulle.
  const proches = cur === null ? [] : (groups.find((g) => g.some((k) => Math.abs(x(k.t) - x(times[cur])) < 8)) ?? []);

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(nearestIndex(times, from + ((e.clientX - box.left - PAD.left) / innerW) * (to - from)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const n = times.length - 1;
    const step = Math.max(1, Math.round(n / 48));
    const i = cur ?? n;
    const next = e.key === "ArrowLeft" ? i - step : e.key === "ArrowRight" ? i + step : e.key === "Home" ? 0 : e.key === "End" ? n : null;
    if (e.key === "Escape") setAt(null);
    if (next === null) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(n, next)));
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {(series.length > 1 || vus.length > 0) && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
          {series.length > 1 && series.map((s) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <svg width={18} height={6} aria-hidden>
                <line x1={0} x2={18} y1={3} y2={3} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} />
              </svg>
              {s.label}
            </li>
          ))}
          {vus.length > 0 && (
            <li className="inline-flex items-center gap-1.5">
              <svg width={8} height={6} aria-hidden>
                <path d="M0,0h8l-4,6z" className="fill-fg-2" />
              </svg>
              {vus.length > 1 && marksLabel ? marksLabel(vus.length) : <span dir="auto">{vus[0].label}</span>}
            </li>
          )}
        </ul>
      )}
      <div ref={ref} dir="ltr" className="relative" style={{ height }}>
        <svg
          width={W}
          height={height}
          className="absolute inset-0 touch-pan-y rounded focus-visible:outline focus-visible:outline-2"
          role="img"
          aria-label={label}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={onKey}
        >
          {ticks.filter((v) => v <= top).map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-line"} />
              <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className="fill-fg-3 tabular-nums">{format(v)}</text>
            </g>
          ))}
          {timeTicks(from, to, Math.max(2, Math.floor(innerW / 64))).map(({ t, day }) => (
            <text key={t} x={x(t)} y={height - 7} textAnchor="middle" fontSize={11} className="fill-fg-3 tabular-nums">{day ? f.dayShort(t) : f.time(t)}</text>
          ))}
          {thresholds.map((k) => (
            <g key={k.label}>
              <line x1={PAD.left} x2={PAD.left + innerW} y1={y(k.value)} y2={y(k.value)} stroke={k.color} strokeOpacity={0.7} strokeDasharray="2 4" />
              <text x={PAD.left + 4} y={y(k.value) - 4} fontSize={11} className="fill-fg-3">{k.label}</text>
            </g>
          ))}
          {groups.map((g, i) => {
            const mx = x(g[0].t);
            return (
              <g key={`${g[0].t}-${i}`}>
                <line x1={mx} x2={mx} y1={PAD.top - 6} y2={PAD.top + innerH} className="stroke-fg-3" strokeDasharray="3 3" />
                <path d={`M${mx - 4},${PAD.top - 12}h8l-4,6z`} className="fill-fg-2" />
              </g>
            );
          })}
          {series.map((s) => (
            <path
              key={s.key}
              d={linePath(s.values.map((v, i) => (v === null ? null : { x: x(times[i]), y: y(v) })))}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.dash}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {series.map((s, i) => {
            const v = last[i];
            if (v === null) return null;
            return (
              <g key={s.key}>
                <circle cx={x(to)} cy={y(v)} r={4} fill={s.color} strokeWidth={2} className="stroke-surface" />
                <text x={x(to) + 8} y={ends[i] + 4} fontSize={12} fontWeight={600} className="fill-fg tabular-nums">{format(v)}</text>
              </g>
            );
          })}
          {cur !== null && (
            <g>
              <line x1={x(times[cur])} x2={x(times[cur])} y1={PAD.top} y2={PAD.top + innerH} className="stroke-fg-2" />
              {series.map((s) => {
                const v = s.values[cur];
                return v === null || v === undefined ? null : <circle key={s.key} cx={x(times[cur])} cy={y(v)} r={4} fill={s.color} strokeWidth={2} className="stroke-surface" />;
              })}
            </g>
          )}
        </svg>
        {cur !== null && (
          <ChartTip x={x(times[cur])} y={PAD.top} width={W}>
            <span className="mb-1 block font-semibold tabular-nums">{f.dayTime(times[cur])}</span>
            {series.map((s) => (
              <TipRow key={s.key} color={s.color} dash={!!s.dash} label={s.label} value={s.values[cur] === null ? "—" : format(s.values[cur] as number)} />
            ))}
            {proches.length > 0 && (
              <span className="mt-1 block border-t border-line pt-1 text-fg-2">
                {proches.length > 3 && marksLabel ? marksLabel(proches.length) : proches.map((k, i) => <span key={i} dir="auto" className="block [text-align:match-parent]">{k.label}</span>)}
              </span>
            )}
          </ChartTip>
        )}
        {/* Le relevé pointé au clavier se dit ; à la souris, l'infobulle suffit. */}
        <p className="sr-only" aria-live="polite">
          {cur !== null && `${f.dayTime(times[cur])} — ${series.map((s) => `${s.label} ${s.values[cur] === null ? "—" : format(s.values[cur] as number)}`).join(", ")}`}
        </p>
      </div>
    </div>
  );
}

/** Une petite courbe sans axe, dans une ligne de tableau : elle dit une allure, la valeur est écrite à côté. */
export function Sparkline({ values, color, width = 88, height = 22 }: { values: readonly number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return <span className="inline-block" style={{ width, height }} aria-hidden />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => ({ x: 2 + (i / (values.length - 1)) * (width - 6), y: hi === lo ? height / 2 : 3 + (1 - (v - lo) / span) * (height - 6) }));
  const end = pts[pts.length - 1];
  return (
    <svg width={width} height={height} aria-hidden className="shrink-0" direction="ltr">
      <path d={linePath(pts)} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={end.x} cy={end.y} r={2.5} fill={color} />
    </svg>
  );
}
