"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useVigilance } from "@/components/anticipation/parts";
import { useScenarioWords } from "@/components/scenarios/words";
import type { RegionWatch } from "@/lib/anticipation/vigilance";
import { HAZARD_ICON, SCENARIO_HAZARDS, type CoverCell, type CoverState } from "@/lib/scenarios";

/** L'état d'une case dans l'échelle d'états de la plateforme. */
const SIGNAL: Record<CoverState, "ok" | "info" | "warn" | "crit" | "idle"> = { used: "ok", played: "info", draft: "warn", missing: "crit", none: "idle" };

/** Ce que la station a joué : une région par ligne, un aléa par colonne. Une case ouvre ses scénarios, ou en pose un. */
export function CoverPanel({ cover, regions, onPick }: { cover: readonly (readonly CoverCell[])[]; /** La vigilance telle qu'elle est lue ; `null` quand elle ne l'est pas : les manques ne se voient pas. */ regions: readonly RegionWatch[] | null; onPick: (c: CoverCell) => void }) {
  const watched = regions !== null;
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const v = useVigilance();
  const { n } = useFormat();
  const missing = cover.flat().filter((c) => c.state === "missing");

  const cellOf = (c: CoverCell): HeatCell => ({
    text: c.state === "none" ? "–" : c.state === "missing" ? "!" : n(c.scenarios.length),
    sub: c.state === "missing" ? v.low(v.level(c.level)) : undefined,
    signal: SIGNAL[c.state],
    title: tpl(d.cover_cell, { region: c.region, hazard: v.low(w.hazard(c.hazard)), state: v.low(d.cover_state[c.state]) }),
    onOpen: () => onPick(c),
  });

  return (
    <DashPanel
      title={d.cover}
      className={SPAN.wide}
      insight={!watched ? d.cover_no_watch : missing.length > 0 ? tpl(d.cover_insight_missing, { n: n(missing.length) }) : v.calm(d.cover_insight_ok, regions ?? [])}
    >
      <div className="flex flex-col gap-2">
        <HeatMatrix
          caption={d.cover}
          corner={d.cover_corner}
          columns={SCENARIO_HAZARDS.map((h) => ({
            key: h,
            title: w.hazard(h),
            label: (
              <span className="inline-flex flex-col items-center gap-1">
                <Icon path={HAZARD_ICON[h]} size={15} className="text-sec" />
                {w.hazard(h)}
              </span>
            ),
          }))}
          rows={cover.map((row) => ({ key: row[0].region, label: row[0].region, cells: row.map(cellOf) }))}
        />
        <p className="text-[11px] leading-snug text-fg-3">{d.cover_hint}</p>
      </div>
    </DashPanel>
  );
}
