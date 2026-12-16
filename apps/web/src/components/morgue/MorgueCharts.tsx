"use client";

// ============================================================================
// IRIS — service morgue : la vue « Analyse » (ADR 0034)
//
// Les mêmes panneaux que Moyens et Personnel, sans dépendance : des barres en
// ligne dont la longueur suit le total de la ligne (comparaison entre
// lignes), une légende chiffrée, et pour chacun la bascule en tableau — la
// couleur ne porte jamais seule. Quatre questions de l'état-major :
//   - combien de places reste-t-il dans le réseau ? (cadran) ;
//   - où sont-elles ? (présents et libres par région) ;
//   - où en est l'identification ? (corps par statut DVI) ;
//   - quels sites sont pleins ou sous tension ? (sites par échelon et charge).
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { ArcGauge } from "@/components/console";
import { Bascule, ChartEmpty, MiniTable } from "@/components/charts/ChartParts";
import { MORGUE_LEVEL_ORDER, MORGUE_LOADS, type MorgueLoad } from "@/components/morgue/morgueConsole";
import { loadOfOccupancy } from "@/lib/soins";
import { LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { DVI_STATUSES, type DviStatus } from "@/lib/types";
import type { SiteLevel } from "@/lib/morgue";

const LOAD_FILL: Record<MorgueLoad, string> = { free: "bg-emerald-500", tight: "bg-amber-500", full: "bg-danger-500", closed: "bg-fg-3/50" };
const DVI_FILL: Record<DviStatus, string> = { unidentified: "bg-amber-500", in_progress: "bg-blue-500", identified: "bg-emerald-500", released: "bg-fg-3/50" };
const PLACE_FILL = { present: "bg-blue-500", free: "bg-emerald-500" } as const;

export interface RegionPlaces {
  region: string;
  present: number;
  free: number;
}

/** Une ligne de barre empilée : le libellé, les parts, le total écrit. */
function Rangee({ label, parts, total, max, detail }: { label: string; parts: { key: string; value: number; fill: string }[]; total: number; max: number; detail: string }) {
  const { n } = useFormat();
  return (
    <li className="grid grid-cols-[minmax(0,38%)_minmax(0,1fr)_2.75rem] items-center gap-2.5">
      <span dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]" title={label}>
        {label}
      </span>
      <span className="flex h-2.5 min-w-0 gap-0.5 overflow-hidden rounded-full" title={detail} style={{ width: `${(100 * total) / Math.max(1, max)}%` }} aria-hidden>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span key={p.key} className={`h-full first:rounded-s-full last:rounded-e-full ${p.fill}`} style={{ flexGrow: p.value, flexBasis: 0 }} />
          ))}
      </span>
      <span className="text-end text-xs font-semibold tabular-nums text-fg">
        <span aria-hidden>{n(total)}</span>
        <span className="sr-only">{detail}</span>
      </span>
    </li>
  );
}

function Legende({ items }: { items: { key: string; label: string; fill: string; value: number }[] }) {
  const { n } = useFormat();
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
      {items.map((i) => (
        <li key={i.key} className="inline-flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${i.fill}`} aria-hidden />
          {i.label}
          <span className="font-semibold tabular-nums text-fg">{n(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** 1 · Le cadran du réseau ouvert : présents sur places. */
export function NetworkRing({ present, capacity, sites }: { present: number; capacity: number; sites: number }) {
  const km = useModules().console.morgues;
  const { n, pct } = useFormat();
  const occ = capacity > 0 ? Math.min(100, (100 * present) / capacity) : null;
  const signal = occ === null ? "idle" : LOAD_SIGNAL[loadOfOccupancy(occ)];
  return (
    <Panel title={km.ring_label} subtitle={tpl(km.ring_sub, { n: n(Math.max(0, capacity - present)) })}>
      <div className="flex flex-col items-center gap-3">
        <ArcGauge value={occ} signal={signal} label={km.gauge_label} display={occ === null ? undefined : pct(occ)} sub={tpl(km.gauge_sub, { p: n(present), c: n(capacity) })} />
        <dl className="grid w-full grid-cols-3 gap-2 text-center">
          {[
            { k: km.present, v: present },
            { k: km.free, v: Math.max(0, capacity - present) },
            { k: km.m_sites, v: sites },
          ].map((x) => (
            <div key={x.k} className="rounded-lg border border-line px-2 py-1.5">
              <dt className="text-[11px] text-fg-3">{x.k}</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-fg">{n(x.v)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

/** 2 · Présents et libres par région. */
export function PlacesByRegion({ rows }: { rows: readonly RegionPlaces[] }) {
  const km = useModules().console.morgues;
  const mt = useModules().materiel;
  const { n } = useFormat();
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r.present + r.free));
  return (
    <Panel title={km.ch_regions} subtitle={km.ch_regions_sub} actions={rows.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {rows.length === 0 ? (
        <ChartEmpty>{km.empty}</ChartEmpty>
      ) : table ? (
        <MiniTable caption={km.ch_regions} headers={[km.ch_regions, km.present, km.free, mt.col_total]} rows={rows.map((r) => [r.region, n(r.present), n(r.free), n(r.present + r.free)])} />
      ) : (
        <>
          <Legende
            items={[
              { key: "present", label: km.present, fill: PLACE_FILL.present, value: rows.reduce((s, r) => s + r.present, 0) },
              { key: "free", label: km.free, fill: PLACE_FILL.free, value: rows.reduce((s, r) => s + r.free, 0) },
            ]}
          />
          <ul className="flex flex-col gap-1.5">
            {rows.map((r) => (
              <Rangee
                key={r.region}
                label={r.region}
                total={r.present + r.free}
                max={max}
                detail={`${r.region} : ${n(r.present)} ${km.present.toLocaleLowerCase()}, ${n(r.free)} ${km.free.toLocaleLowerCase()}`}
                parts={[
                  { key: "present", value: r.present, fill: PLACE_FILL.present },
                  { key: "free", value: r.free, fill: PLACE_FILL.free },
                ]}
              />
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

/** 3 · Corps par statut d'identification. */
export function BodiesByStatus({ counts, onSelect }: { counts: Record<DviStatus, number>; onSelect?: (s: DviStatus) => void }) {
  const m = useModules();
  const km = m.console.morgues;
  const { n } = useFormat();
  const [table, setTable] = useState(false);
  const total = DVI_STATUSES.reduce((s, st) => s + counts[st], 0);
  const max = Math.max(1, ...DVI_STATUSES.map((st) => counts[st]));
  return (
    <Panel title={km.ch_status} subtitle={km.ch_status_sub} actions={total > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {total === 0 ? (
        <ChartEmpty>{m.morgue.no_record}</ChartEmpty>
      ) : table ? (
        <MiniTable caption={km.ch_status} headers={[km.ch_status, m.materiel.col_total]} rows={DVI_STATUSES.map((st) => [m.resp.dvi_status[st], n(counts[st])])} />
      ) : (
        <ul className="flex flex-col gap-1.5">
          {DVI_STATUSES.map((st) => (
            <li key={st} className="grid grid-cols-[minmax(0,38%)_minmax(0,1fr)_2.75rem] items-center gap-2.5">
              {onSelect ? (
                <button
                  type="button"
                  className="min-h-[32px] truncate rounded text-start text-xs text-fg-2 underline-offset-2 hover:text-fg hover:underline focus-visible:outline focus-visible:outline-2"
                  onClick={() => onSelect(st)}
                >
                  {m.resp.dvi_status[st]}
                </button>
              ) : (
                <span className="truncate text-xs text-fg-2">{m.resp.dvi_status[st]}</span>
              )}
              <span className="h-2.5 min-w-0 rounded-full bg-surface-3" aria-hidden>
                <span className={`block h-full rounded-full ${DVI_FILL[st]}`} style={{ width: `${(100 * counts[st]) / max}%` }} />
              </span>
              <span className="text-end text-xs font-semibold tabular-nums text-fg">{n(counts[st])}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** 4 · Sites par échelon, chacun réparti par charge. */
export function SitesByLevel({ rows }: { rows: readonly { level: SiteLevel; counts: Record<MorgueLoad, number> }[] }) {
  const m = useModules();
  const km = m.console.morgues;
  const { n } = useFormat();
  const [table, setTable] = useState(false);
  const label: Record<SiteLevel, string> = { regional: m.morgue.level_regional, city: m.morgue.level_city, mobile: m.morgue.level_mobile };
  const lignes = MORGUE_LEVEL_ORDER.map((l) => rows.find((r) => r.level === l)).filter((r): r is NonNullable<typeof r> => !!r);
  const tot = (r: (typeof lignes)[number]) => MORGUE_LOADS.reduce((s, x) => s + r.counts[x], 0);
  const max = Math.max(1, ...lignes.map(tot));
  return (
    <Panel title={km.ch_levels} actions={lignes.length > 0 && <Bascule table={table} onToggle={() => setTable((v) => !v)} />}>
      {lignes.length === 0 ? (
        <ChartEmpty>{km.empty}</ChartEmpty>
      ) : table ? (
        <MiniTable
          caption={km.ch_levels}
          headers={[km.ch_levels, ...MORGUE_LOADS.map((x) => km.load_pl[x]), m.materiel.col_total]}
          rows={lignes.map((r) => [label[r.level], ...MORGUE_LOADS.map((x) => n(r.counts[x])), n(tot(r))])}
        />
      ) : (
        <>
          <Legende items={MORGUE_LOADS.map((x) => ({ key: x, label: km.load_pl[x], fill: LOAD_FILL[x], value: lignes.reduce((s, r) => s + r.counts[x], 0) }))} />
          <ul className="flex flex-col gap-1.5">
            {lignes.map((r) => (
              <Rangee
                key={r.level}
                label={`${km.code[r.level]} · ${label[r.level]}`}
                total={tot(r)}
                max={max}
                detail={`${label[r.level]} : ${MORGUE_LOADS.filter((x) => r.counts[x] > 0)
                  .map((x) => `${n(r.counts[x])} ${km.load_pl[x].toLocaleLowerCase()}`)
                  .join(", ")}`}
                parts={MORGUE_LOADS.map((x) => ({ key: x, value: r.counts[x], fill: LOAD_FILL[x] }))}
              />
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
