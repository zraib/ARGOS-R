"use client";

// ============================================================================
// IRIS — croquis des sites d'un registre
//
// Où sont les capacités, et dans quel état : le contour du pays, une bulle par
// site (aire = capacité, couleur = état), les incidents ouverts en losange.
// Quand tous les sites tiennent dans un coin du pays, le croquis s'y cadre et
// un médaillon dit où ce coin se trouve ; un bouton revient au pays entier.
//
// Ce n'est pas la carte opérationnelle : ni fond, ni zoom libre. Le tableau du
// panneau donne la liste, et un clic ouvre la fiche.
// ============================================================================

import { useMemo, useState, type PointerEvent } from "react";
import { MOROCCO_POLY } from "@/lib/map/morocco";
import { placeLabels } from "@/lib/charts/labels";
import { boundsOf, bubbleRadius, projector, type LngLat } from "@/lib/charts/project";
import { ChartTip, TipRow } from "@/components/charts/ChartTip";
import { useWidth } from "@/components/charts/useWidth";
import { SERIE } from "@/components/charts/palette";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";

export interface SitePoint {
  id: string;
  label: string;
  ll: LngLat;
  size: number;
  color: string;
  facts?: readonly { label: string; value: string }[];
}

export interface MapIncident {
  id: string;
  label: string;
  ll: LngLat;
}

/** Villes repères, de la plus utile à la moins utile ; écrites seulement si elles tombent dans le cadre et trouvent une place (`placeLabels`). Au bord de l'Atlantique, le nom s'écrit d'abord côté océan. */
const TOWNS: readonly { name: string; ll: LngLat; major: boolean; sea?: boolean }[] = [
  { name: "Rabat", ll: [-6.84, 34.02], major: true, sea: true },
  { name: "Marrakech", ll: [-7.99, 31.63], major: true },
  { name: "Tanger", ll: [-5.81, 35.77], major: true, sea: true },
  { name: "Agadir", ll: [-9.6, 30.42], major: true, sea: true },
  { name: "Oujda", ll: [-1.91, 34.68], major: true },
  { name: "Laâyoune", ll: [-13.2, 27.15], major: true, sea: true },
  { name: "Dakhla", ll: [-15.93, 23.68], major: true },
  { name: "Fès", ll: [-5.0, 34.03], major: true },
  { name: "Errachidia", ll: [-4.43, 31.93], major: true },
  { name: "Casablanca", ll: [-7.59, 33.57], major: false, sea: true },
  { name: "Amizmiz", ll: [-8.24, 31.21], major: false },
  { name: "Asni", ll: [-7.98, 31.25], major: false },
  { name: "Taroudant", ll: [-8.88, 30.47], major: false },
];

const COUNTRY = boundsOf(MOROCCO_POLY, 0.03)!;
/** En deçà de cette part du pays (en latitude), le croquis se cadre sur les sites. */
const NARROW = 4;

export function SiteMap({
  label,
  sites,
  sizeLabel,
  incidents = [],
  onOpen,
  height = 320,
}: {
  label: string;
  sites: readonly SitePoint[];
  /** Ce que mesure la taille d'une bulle (« lits armés »). */
  sizeLabel: string;
  incidents?: readonly MapIncident[];
  onOpen?: (id: string) => void;
  height?: number;
}) {
  const d = useModules().tableaux;
  const [ref, W] = useWidth<HTMLDivElement>(360);
  const [whole, setWhole] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const near = useMemo(() => boundsOf(sites.map((s) => s.ll), 0.25), [sites]);
  const narrow = near !== null && near.north - near.south < NARROW && near.east - near.west < NARROW * 1.4;
  const zoomed = narrow && !whole;
  const { at } = projector(zoomed ? near : COUNTRY, W, height);
  const outline = MOROCCO_POLY.map((p) => at(p)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const max = Math.max(1, ...sites.map((s) => s.size));
  // Un registre nombreux se dessine plus petit : ses bulles se gênent déjà.
  const rMax = zoomed ? 20 : sites.length > 40 ? 10 : 14;
  const marks = [...sites].sort((a, b) => b.size - a.size).map((s) => ({ s, ...at(s.ll), r: bubbleRadius(s.size, max, sites.length > 40 ? 2.5 : 3.5, rMax) }));
  const inside = (p: { x: number; y: number }) => p.x > 4 && p.x < W - 4 && p.y > 4 && p.y < height - 4;
  const cur = marks.find((m) => m.s.id === hover);
  const over = incidents.map((i) => ({ i, ...at(i.ll) })).filter(inside);
  const curInc = over.find((k) => `inc:${k.i.id}` === hover);
  const inset = { w: 74, h: 84 };
  const asks = TOWNS.filter((t) => zoomed || t.major).map((t) => ({ name: t.name, sea: t.sea, ...at(t.ll) })).filter(inside);
  const towns = placeLabels(
    asks,
    [...marks, ...over.map((k) => ({ x: k.x, y: k.y, r: 7 }))],
    W,
    height,
    zoomed ? [{ x0: W - inset.w - 6, y0: 6, x1: W - 6, y1: 6 + inset.h }] : [],
  );

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best: { id: string; d: number } | null = null;
    for (const m of marks) {
      const dist = Math.max(0, Math.hypot(m.x - px, m.y - py) - m.r);
      if (dist < 12 && (!best || dist <= best.d)) best = { id: m.s.id, d: dist };
    }
    for (const k of over) if (Math.hypot(k.x - px, k.y - py) < 9) best = { id: `inc:${k.i.id}`, d: 0 };
    setHover(best?.id ?? null);
  };

  // Le médaillon : le pays entier, le cadre courant dedans.
  const mini = projector(COUNTRY, inset.w, inset.h);
  const frame = near && { a: mini.at([near.west, near.north]), b: mini.at([near.east, near.south]) };

  return (
    <div className="flex flex-col gap-2">
      <div ref={ref} dir="ltr" className="relative overflow-hidden rounded-lg bg-surface-2" style={{ height }}>
        <svg
          width={W}
          height={height}
          className={`absolute inset-0 ${cur && onOpen ? "cursor-pointer" : ""}`}
          role="img"
          aria-label={label}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onClick={() => cur && onOpen?.(cur.s.id)}
        >
          <polygon points={outline} className="fill-surface stroke-line-strong" strokeLinejoin="round" />
          {towns.map((v) => <circle key={v.name} cx={v.x} cy={v.y} r={1.5} className="fill-fg-3" />)}
          {marks.map(({ s, x, y, r }) => (
            <circle key={s.id} cx={x} cy={y} r={r} fill={s.color} fillOpacity={hover === null || hover === s.id ? 0.75 : 0.35} strokeWidth={hover === s.id ? 2 : 1} className={hover === s.id ? "stroke-fg" : "stroke-surface"} />
          ))}
          {over.map(({ i, x, y }) => (
            <path key={i.id} d={`M${x},${y - 7}l7,7l-7,7l-7,-7z`} fill={SERIE.critique} strokeWidth={1.5} className="stroke-surface" />
          ))}
          {/* Les noms par-dessus, cernés de la couleur du fond, là où les bulles les gênent le moins. */}
          {towns.map((v) => (
            <g key={v.name} className="pointer-events-none">
              {v.tie && <line x1={v.x} y1={v.y} x2={v.tie.x} y2={v.tie.y} strokeWidth={1} className="stroke-fg-3" />}
              {v.tie && <circle cx={v.x} cy={v.y} r={1.5} className="fill-fg" />}
              <text x={(v.box.x0 + v.box.x1) / 2} y={v.box.y1 - 2} textAnchor="middle" fontSize={11} strokeWidth={3} paintOrder="stroke" className="fill-fg-2 stroke-surface">{v.name}</text>
            </g>
          ))}
          {zoomed && frame && (
            <g transform={`translate(${W - inset.w - 6},6)`} aria-hidden>
              <rect width={inset.w} height={inset.h} rx={6} className="fill-surface-2 stroke-line" />
              <polygon points={MOROCCO_POLY.map((p) => mini.at(p)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} className="fill-surface-3 stroke-line-strong" />
              <rect x={frame.a.x} y={frame.a.y} width={Math.max(5, frame.b.x - frame.a.x)} height={Math.max(5, frame.b.y - frame.a.y)} fill="none" strokeWidth={1.5} stroke={SERIE.section} />
            </g>
          )}
        </svg>
        {cur && (
          <ChartTip x={cur.x} y={Math.min(cur.y, height - 100)} width={W}>
            <span dir="auto" className="mb-1 block font-semibold">{cur.s.label}</span>
            {cur.s.facts?.map((f) => <TipRow key={f.label} label={f.label} value={f.value} />)}
          </ChartTip>
        )}
        {curInc && (
          <ChartTip x={curInc.x} y={Math.min(curInc.y, height - 60)} width={W}>
            <span dir="auto" className="block font-semibold">{curInc.i.label}</span>
          </ChartTip>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-fg-3">
        <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{tpl(d.map_size, { what: sizeLabel })}</span>
          {over.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <svg width={12} height={12} aria-hidden><path d="M6,0l6,6l-6,6l-6,-6z" fill={SERIE.critique} /></svg>
              {d.map_incident}
            </span>
          )}
        </span>
        {narrow && (
          <button type="button" className="cible-tactile font-medium text-accent hover:underline" aria-pressed={whole} onClick={() => setWhole((v) => !v)}>
            {whole ? d.map_zoom : d.map_whole}
          </button>
        )}
      </div>
    </div>
  );
}
