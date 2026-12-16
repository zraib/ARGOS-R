"use client";

// ============================================================================
// IRIS — Abris, vue « Analyse » : la composition des hébergés du réseau
//
// Le même dessin que le tableau de capacité, à l'échelle du réseau : une
// barre longue comme toutes les places, remplie des hébergés par âge, les
// places libres en pointillés. Mêmes couleurs que la liste et la fiche : un
// enfant a la même teinte partout sur l'écran.
// ============================================================================

import { useDict, useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { CapacityBar, CapacityLegend } from "@/components/abris/CapacityBar";
import { useBarLabel } from "@/components/abris/CapacityBoard";
import type { NetworkReading } from "@/lib/entites";

export function NetworkComposition({ reading: r }: { reading: NetworkReading }) {
  const t = useDict();
  const a = useModules().entites.ab;
  const { n, pct } = useFormat();
  const barLabel = useBarLabel();
  const census = { ...r.census, unknown: Math.max(0, r.occupants - r.census.counted), counted: r.census.counted > 0 };
  const share = (v: number) => (r.occupants > 0 ? pct(Math.round((100 * v) / r.occupants)) : undefined);
  return (
    <Panel title={t.ops_composition}>
      {r.occupants === 0 || !census.counted ? (
        <p className="text-[13px] leading-snug text-fg-3">{t.ops_no_census}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <CapacityBar capacity={r.capacity} census={census} size="lg" label={barLabel({ occupants: r.occupants, capacity: r.capacity }, census)} />
          <CapacityLegend
            items={[
              { key: "children", label: t.ops_children, value: n(census.children), sub: share(census.children) },
              { key: "adults", label: t.ops_adults, value: n(census.adults), sub: share(census.adults) },
              { key: "elderly", label: t.ops_elderly, value: n(census.elderly), sub: share(census.elderly) },
              ...(census.unknown > 0 ? [{ key: "unknown" as const, label: a.legend_unknown, value: n(census.unknown), sub: share(census.unknown) }] : []),
              { key: "free", label: a.legend_free, value: n(r.placesLeft) },
            ]}
          />
        </div>
      )}
    </Panel>
  );
}
