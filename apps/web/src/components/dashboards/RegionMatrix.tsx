"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { LEVEL_SIGNAL } from "@/components/dashboards/CareChain";
import { levelOf, type RegionCapacity } from "@/lib/dashboards/synthese";

/**
 * Région par région : le chiffre dit ce qui reste libre, la teinte ce qui est
 * déjà pris. Une colonne sans aucune capacité déclarée ne s'affiche pas.
 */
export function RegionMatrix({ regions }: { regions: readonly RegionCapacity[] }) {
  const r = useModules().tableaux.ov.regions;
  const { n, pct } = useFormat();
  const columns = (
    [
      { free: "bedsFree", pct: "bedsPct", label: r.beds, title: r.beds },
      { free: "icuFree", pct: "icuPct", label: r.icu, title: r.icu_title },
      { free: "places", pct: "placesPct", label: r.places, title: r.places },
      { free: "bodies", pct: "bodiesPct", label: r.bodies, title: r.bodies },
    ] as const
  ).filter((c) => regions.some((x) => x[c.free] !== null));
  const ready = regions.some((x) => x.ready !== null);

  const cellOf = (x: RegionCapacity, c: (typeof columns)[number]): HeatCell | null => {
    const [free, taken] = [x[c.free], x[c.pct]];
    if (free === null || taken === null) return null;
    const level = levelOf(taken);
    return {
      text: n(free),
      level: taken / 100,
      signal: level === "ok" ? undefined : LEVEL_SIGNAL[level],
      title: tpl(r.cell, { region: x.region, what: c.title, n: n(free), p: pct(taken) }),
    };
  };
  const readyOf = (x: RegionCapacity): HeatCell | null => (x.ready === null ? null : { text: n(x.ready), title: tpl(r.cell_ready, { region: x.region, n: n(x.ready) }) });

  return (
    <div className="flex flex-col gap-2">
      <HeatMatrix
        caption={r.title}
        corner={r.region}
        columns={[...columns.map((c) => ({ key: c.free, label: c.label, title: c.title })), ...(ready ? [{ key: "ready", label: r.ready }] : [])]}
        rows={regions.map((x) => ({ key: x.region, label: x.region, cells: [...columns.map((c) => cellOf(x, c)), ...(ready ? [readyOf(x)] : [])] }))}
      />
      <p className="text-[11px] leading-snug text-fg-3">{r.note}</p>
    </div>
  );
}
