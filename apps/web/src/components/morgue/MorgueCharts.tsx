"use client";

// ============================================================================
// IRIS — service morgue : les places et les sites, en panneaux (ADR 0034),
// repris par le tableau de bord des morgues (ADR 0037)
//
// Les mêmes panneaux que Moyens et Personnel, sans dépendance : des barres en
// ligne dont la longueur suit le total de la ligne (comparaison entre
// lignes), une légende chiffrée, et pour chacun la bascule en tableau — la
// couleur ne porte jamais seule. Deux questions de l'état-major :
//   - où reste-t-il des places ? (présents et libres par région) ;
//   - quels sites sont pleins ou sous tension ? (sites par échelon et charge).
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { Bascule, ChartEmpty, MiniTable } from "@/components/charts/ChartParts";
import { MORGUE_LEVEL_ORDER, MORGUE_LOADS, type MorgueLoad } from "@/components/morgue/morgueConsole";
import type { SiteLevel } from "@/lib/morgue";

const LOAD_FILL: Record<MorgueLoad, string> = { free: "bg-emerald-500", tight: "bg-amber-500", full: "bg-danger-500", closed: "bg-fg-3/50" };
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
