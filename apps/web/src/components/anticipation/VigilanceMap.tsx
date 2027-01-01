"use client";

// ============================================================================
// IRIS — carte de vigilance : chaque province à sa couleur, un jour donné
//
// La station connaît les chefs-lieux, où la prévision est lue, pas les limites
// administratives : le pays est découpé autour d'eux (`lib/anticipation/cells`)
// et le panneau le dit. Les régions sont cernées d'un trait plus fort. Le
// tableau du panneau porte les mêmes niveaux, en toutes lettres.
// ============================================================================

import { useId, useMemo, useState, type PointerEvent } from "react";
import { MOROCCO_POLY } from "@/lib/map/morocco";
import { TOWNS } from "@/lib/map/towns";
import { placeLabels } from "@/lib/charts/labels";
import { boundsOf, projector, type LngLat } from "@/lib/charts/project";
import { bordersPath, cellPath, cellsOf } from "@/lib/anticipation/cells";
import type { Level } from "@/lib/anticipation/vigilance";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import type { MapIncident } from "@/components/charts/SiteMap";
import { useWidth } from "@/components/charts/useWidth";
import { SERIE_VIGILANCE } from "@/components/charts/palette";

export interface MapProvince {
  key: string;
  region: string;
  ll: LngLat;
  level: Level | null;
  facts: readonly { label: string; value: string }[];
}

const COUNTRY = boundsOf(MOROCCO_POLY, 0.02)!;

export function VigilanceMap({
  label,
  provinces,
  legend,
  incidents = [],
  incidentLabel,
  onOpen,
  height = 440,
}: {
  label: string;
  provinces: readonly MapProvince[];
  /** Les niveaux présents à l'écran, avec leur nom ; `null` : sans donnée. */
  legend: readonly { level: Level | null; label: string }[];
  incidents?: readonly MapIncident[];
  incidentLabel: string;
  onOpen?: (region: string) => void;
  height?: number;
}) {
  const id = useId().replace(/[^\w-]/g, "");
  const [ref, W] = useWidth<HTMLDivElement>(520);
  const [hover, setHover] = useState<{ key: string; x: number; y: number } | null>(null);
  const { at } = useMemo(() => projector(COUNTRY, W, height), [W, height]);
  // Le découpage ne dépend que des chefs-lieux et de la taille du cadre, pas du jour montré.
  const places = provinces.map((p) => `${p.key}:${p.ll.join()}`).join("|");
  const { cells, borders } = useMemo(() => {
    const made = cellsOf(provinces.map((p) => ({ key: p.key, ...at(p.ll) })), W, height);
    const region = new Map(provinces.map((p) => [p.key, p.region]));
    return { cells: made.map((c) => ({ key: c.key, d: cellPath(c) })), borders: bordersPath(made, (k) => region.get(k) ?? "") };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, at, W, height]);

  const outline = MOROCCO_POLY.map((p) => at(p)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const byKey = new Map(provinces.map((p) => [p.key, p]));
  const over = incidents.map((i) => ({ i, ...at(i.ll) })).filter((k) => k.x > 4 && k.x < W - 4 && k.y > 4 && k.y < height - 4);
  const towns = placeLabels(TOWNS.filter((t) => t.major).map((t) => ({ name: t.name, sea: t.sea, ...at(t.ll) })), over.map((k) => ({ x: k.x, y: k.y, r: 7 })), W, height);
  const cur = hover ? byKey.get(hover.key) : undefined;
  const near = hover ? over.find((k) => Math.hypot(k.x - hover.x, k.y - hover.y) < 10) : undefined;

  const move = (key: string) => (e: PointerEvent<SVGPathElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    setHover({ key, x: e.clientX - box.left, y: e.clientY - box.top });
  };
  const fillOf = (l: Level | null) => (l === null ? `url(#${id}-vide)` : SERIE_VIGILANCE[l]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={ref} dir="ltr" className="relative overflow-hidden rounded-lg bg-surface-2" style={{ height }}>
        <svg width={W} height={height} className="absolute inset-0" role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
          <defs>
            <clipPath id={`${id}-pays`}>
              <polygon points={outline} />
            </clipPath>
            <pattern id={`${id}-vide`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={6} height={6} className="fill-surface" />
              <line x1={0} x2={0} y1={0} y2={6} strokeWidth={2} className="stroke-line-strong" />
            </pattern>
          </defs>
          <polygon points={outline} className="fill-surface" />
          <g clipPath={`url(#${id}-pays)`}>
            {cells.map((c) => {
              const p = byKey.get(c.key);
              return (
                <path
                  key={c.key}
                  d={c.d}
                  fill={fillOf(p?.level ?? null)}
                  strokeWidth={0.75}
                  className={`stroke-surface ${onOpen ? "cursor-pointer" : ""}`}
                  onPointerMove={move(c.key)}
                  onPointerDown={move(c.key)}
                  onClick={() => p && onOpen?.(p.region)}
                />
              );
            })}
            <path d={borders} fill="none" strokeWidth={1.5} className="pointer-events-none stroke-fg-2" strokeOpacity={0.65} />
            {cur && <path d={cells.find((c) => c.key === cur.key)?.d} fill="none" strokeWidth={2.5} className="pointer-events-none stroke-fg" />}
          </g>
          <polygon points={outline} fill="none" strokeWidth={1.25} strokeLinejoin="round" className="pointer-events-none stroke-line-strong" />
          <g className="pointer-events-none">
            {over.map(({ i, x, y }) => (
              <path key={i.id} d={`M${x},${y - 7}l7,7l-7,7l-7,-7z`} strokeWidth={1.5} className="fill-fg stroke-surface" />
            ))}
            {towns.map((v) => (
              <g key={v.name}>
                <circle cx={v.x} cy={v.y} r={1.75} className="fill-fg" />
                {v.tie && <line x1={v.x} y1={v.y} x2={v.tie.x} y2={v.tie.y} strokeWidth={1} className="stroke-fg-2" />}
                <text x={(v.box.x0 + v.box.x1) / 2} y={v.box.y1 - 2} textAnchor="middle" fontSize={11} fontWeight={500} strokeWidth={3} paintOrder="stroke" className="fill-fg stroke-surface">{v.name}</text>
              </g>
            ))}
          </g>
        </svg>
        {hover && cur && (
          <ChartTip x={hover.x} y={Math.min(hover.y + 12, height - 110)} width={W}>
            <span dir="auto" className="block font-semibold">{cur.key}</span>
            <span dir="auto" className="mb-1 block text-fg-3">{cur.region}</span>
            {cur.facts.map((f) => <TipRow key={f.label} label={f.label} value={f.value} />)}
            {near && <TipRow label={incidentLabel} value={near.i.label} />}
          </ChartTip>
        )}
      </div>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-2">
        {legend.map((l) => (
          <li key={l.label} className="inline-flex items-center gap-1.5">
            <svg width={12} height={12} aria-hidden><rect width={12} height={12} rx={2} fill={fillOf(l.level)} className="stroke-line-strong" /></svg>
            {l.label}
          </li>
        ))}
        {over.length > 0 && (
          <li className="inline-flex items-center gap-1.5">
            <svg width={12} height={12} aria-hidden><path d="M6,0l6,6l-6,6l-6,-6z" className="fill-fg" /></svg>
            {incidentLabel}
          </li>
        )}
      </ul>
    </div>
  );
}
