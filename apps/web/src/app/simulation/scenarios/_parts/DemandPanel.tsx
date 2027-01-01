"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { BulletRows, type BulletRow } from "@/components/charts/BulletRows";
import { useScenarioWords } from "@/components/scenarios/words";
import { TRIAL_NEEDS, hasToll, played, type Scenario, type TrialNeedKey } from "@/lib/scenarios";

/**
 * Ce que les scénarios joués demandent, besoin par besoin : le plus gros
 * besoin posé, face à ce que la région a au même moment. Deux quantités et
 * leur différence, rien d'autre : aucune note, aucun score.
 */
export function DemandPanel({ scenarios, onOpen, className = SPAN.full }: { scenarios: readonly Scenario[]; onOpen: (id: string) => void; className?: string }) {
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const f = useFormat();
  const live = scenarios.filter((s) => played(s) && hasToll(s.toll));

  /** Pour chaque besoin, le scénario qui en demande le plus. */
  const worst = TRIAL_NEEDS.flatMap((key: TrialNeedKey) => {
    const lines = live.flatMap((s) => {
      const l = s.trial.lines.find((x) => x.key === key);
      return l && l.need > 0 ? [{ s, l }] : [];
    });
    if (lines.length === 0) return [];
    const top = lines.reduce((a, b) => (b.l.need > a.l.need ? b : a));
    return [{ key, scenario: top.s, need: top.l.need, region: top.l.region, gap: top.l.gapRegion, country: top.l.gapCountry }];
  });
  const short = worst.filter((x) => x.gap > 0);

  const rows: BulletRow[] = worst.map((x) => ({
    key: x.key,
    label: w.need(x.key),
    pct: Math.min(100, (x.region / Math.max(1, x.need)) * 100),
    signal: x.country > 0 ? "crit" : x.gap > 0 ? "warn" : "ok",
    value: f.n(x.region),
    sub: `${x.scenario.id} · ${d.trial_col_need} ${f.n(x.need)}`,
    note: x.gap > 0 ? tpl(d.trial_gap, { n: f.n(x.gap) }) : undefined,
  }));

  return (
    <DashPanel
      title={d.demand}
      className={className}
      empty={worst.length === 0 ? d.demand_none : false}
      insight={short.length > 0 ? tpl(d.demand_insight, { n: f.n(new Set(short.map((x) => x.scenario.id)).size) }) : d.demand_holds}
      table={{
        headers: [d.trial, d.trial_col_need, d.trial_col_region, d.trial_col_gap],
        rows: worst.map((x) => ({ key: x.key, cells: [w.need(x.key), f.n(x.need), f.n(x.region), f.n(x.gap)], onOpen: () => onOpen(x.scenario.id) })),
      }}
    >
      <div className="flex flex-col gap-2">
        <BulletRows
          label={d.demand}
          rows={rows}
          onOpen={(key) => {
            const hit = worst.find((x) => x.key === key);
            if (hit) onOpen(hit.scenario.id);
          }}
        />
        <p className="text-[11px] leading-snug text-fg-3">{d.demand_hint}</p>
      </div>
    </DashPanel>
  );
}
