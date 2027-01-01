"use client";

// ============================================================================
// IRIS — une valeur jour par jour, devant ses seuils
//
// Les bandes colorées sont les seuils de vigilance : on lit d'un coup d'œil
// quel jour la ligne entre dans l'orange. Une ligne est mise en avant et
// chiffrée, les autres restent en retrait. L'axe peut descendre sous zéro. Le
// temps va de gauche à droite dans toutes les langues.
// ============================================================================

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { linePath, rangeTicks } from "@/lib/charts/scale";
import type { Band } from "@/lib/anticipation/forecast";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import { SERIE_VIGILANCE } from "@/components/charts/palette";
import { useWidth } from "@/components/charts/useWidth";

export interface BandLine {
  key: string;
  label: string;
  /** `null` : pas de valeur ce jour-là, la ligne s'interrompt. */
  values: readonly (number | null)[];
  /** La ligne mise en avant. */
  main?: boolean;
}

const PAD = { top: 20, right: 14, bottom: 24, left: 40 };
/** Autant de lignes dans l'infobulle, les plus sévères. */
const TIP = 5;

export function BandChart({
  label,
  days,
  titles,
  lines,
  scale,
  levels,
  format,
  falling = false,
  height = 260,
}: {
  label: string;
  /** Étiquettes courtes des jours, et leur nom complet pour l'infobulle. */
  days: readonly string[];
  titles: readonly string[];
  lines: readonly BandLine[];
  scale: { lo: number; hi: number; bands: readonly Band[] };
  /** Le nom des niveaux, écrit dans leur bande. */
  levels: (level: Band["level"]) => string;
  format: (v: number) => string;
  /** C'est la baisse qui alerte : l'infobulle commence par les plus basses. */
  falling?: boolean;
  height?: number;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const innerW = Math.max(40, W - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const step = innerW / Math.max(1, days.length);
  // Des étiquettes plus larges que leur colonne se liraient l'une sur l'autre : on en saute.
  const every = Math.max(1, Math.ceil((Math.max(0, ...days.map((d) => d.length)) * 6 + 6) / step));
  const x = (i: number) => PAD.left + step * (i + 0.5);
  const y = (v: number) => PAD.top + innerH - ((v - scale.lo) / Math.max(0.001, scale.hi - scale.lo)) * innerH;
  const main = lines.find((l) => l.main) ?? lines[0];
  const rest = lines.filter((l) => l !== main);
  const cur = at !== null && at < days.length ? at : null;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(days.length - 1, Math.floor((px - PAD.left) / step))));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "Escape") return setAt(null);
    const next = e.key === "ArrowLeft" ? (cur ?? days.length) - 1 : e.key === "ArrowRight" ? (cur ?? -1) + 1 : null;
    if (next === null) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(days.length - 1, next)));
  };
  const worth = (l: BandLine) => (cur === null ? null : (l.values[cur] ?? null)) ?? (falling ? Infinity : -Infinity);
  const said = cur === null ? [] : [...lines].sort((a, b) => (worth(a) === worth(b) ? 0 : falling ? worth(a) - worth(b) : worth(b) - worth(a)));
  const write = (l: BandLine) => (cur === null || l.values[cur] === null ? "—" : format(l.values[cur]!));
  const shown = said.slice(0, TIP);
  if (main && cur !== null && !shown.includes(main)) shown.push(main);

  return (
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
        {scale.bands.map((b) => (
          <g key={b.level}>
            {b.level > 1 && <rect x={PAD.left} width={innerW} y={y(b.to)} height={Math.max(0, y(b.from) - y(b.to))} fill={SERIE_VIGILANCE[b.level]} fillOpacity={0.16} />}
            {b.level > 1 && y(b.from) - y(b.to) >= 15 && (
              <text x={PAD.left + innerW - 6} y={y(b.to) + 12} textAnchor="end" fontSize={11} className="fill-fg-3">{levels(b.level)}</text>
            )}
          </g>
        ))}
        {rangeTicks(scale.lo, scale.hi, Math.max(2, Math.floor(innerH / 40))).map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={PAD.left + innerW} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-line-strong" : "stroke-line"} />
            <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className="fill-fg-3 tabular-nums">{format(v)}</text>
          </g>
        ))}
        {days.map((d, i) => i % every === 0 && (
          <text key={i} x={x(i)} y={height - 7} textAnchor="middle" fontSize={11} className={i === cur ? "fill-fg" : "fill-fg-3"}>{d}</text>
        ))}
        {cur !== null && <line x1={x(cur)} x2={x(cur)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-fg-3" />}
        {rest.map((l) => (
          <path key={l.key} d={linePath(l.values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) })))} fill="none" strokeWidth={1.25} strokeLinejoin="round" className="stroke-fg-3" strokeOpacity={0.45} />
        ))}
        {main && (
          <>
            <path d={linePath(main.values.map((v, i) => (v === null ? null : { x: x(i), y: y(v) })))} fill="none" strokeWidth={2.25} strokeLinejoin="round" className="stroke-fg" />
            {main.values.map((v, i) => v !== null && (
              <g key={i}>
                <circle cx={x(i)} cy={y(v)} r={3.5} strokeWidth={1.5} className="fill-fg stroke-surface" />
                <text x={x(i)} y={y(v) - 8} textAnchor="middle" fontSize={11} fontWeight={600} strokeWidth={3} paintOrder="stroke" className="fill-fg stroke-surface tabular-nums">{format(v)}</text>
              </g>
            ))}
          </>
        )}
      </svg>
      {cur !== null && (
        <ChartTip x={x(cur)} y={PAD.top} width={W}>
          <span className="mb-1 block font-semibold">{titles[cur]}</span>
          {shown.map((l) => <TipRow key={l.key} label={l.label} value={write(l)} />)}
        </ChartTip>
      )}
      <p className="sr-only" aria-live="polite">{cur !== null && `${titles[cur]} : ${shown.map((l) => `${l.label} ${write(l)}`).join(", ")}`}</p>
    </div>
  );
}
