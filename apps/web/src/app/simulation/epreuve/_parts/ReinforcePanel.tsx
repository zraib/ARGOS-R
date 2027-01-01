"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { BulletRows } from "@/components/charts/BulletRows";
import { useScenarioWords } from "@/components/scenarios/words";
import { reinforcementsOf, verdictOf, type TrialReport } from "@/lib/trial";

/**
 * Qui peut renforcer : pour chaque besoin que la région ne couvre pas, les
 * régions qui en ont le plus de libre. La jauge dit quelle part du manque une
 * région couvrirait ; la phrase dit ce qui resterait à trouver.
 */
export function ReinforcePanel({ report, className }: { report: TrialReport | null; className: string }) {
  const d = useModules().simu.trial;
  const w = useScenarioWords();
  const f = useFormat();
  const gaps = report ? reinforcementsOf(report) : [];
  const verdict = report ? verdictOf(report) : "empty";

  return (
    <Panel title={d.reinforce} subtitle={gaps.length > 0 ? d.reinforce_hint : undefined} className={className}>
      {gaps.length === 0 ? (
        <p className="text-[13px] leading-snug text-fg-2">{verdict === "holds" ? d.reinforce_holds : d.reinforce_start}</p>
      ) : (
        <div className="flex flex-col gap-5">
          {gaps.map(({ line, regions, left }) => (
            <section key={line.key} className="flex flex-col gap-2">
              <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] font-semibold text-fg">
                {w.need(line.key)}
                <span className="text-xs font-normal tabular-nums text-amber-800 dark:text-amber-400">{tpl(d.reinforce_gap, { n: f.n(line.gapRegion) })}</span>
              </h3>
              {regions.length === 0 ? (
                <p className="text-[13px] leading-snug text-fg-2">{d.reinforce_nobody}</p>
              ) : (
                <BulletRows
                  label={w.need(line.key)}
                  rows={regions.map((r) => ({
                    key: r.region,
                    label: r.region,
                    pct: (r.free / line.gapRegion) * 100,
                    signal: r.free >= line.gapRegion ? "ok" : "info",
                    value: f.n(r.free),
                  }))}
                />
              )}
              {regions.length > 0 && (
                <p className={`text-xs leading-snug ${line.gapCountry > 0 ? "text-red-700 dark:text-danger-400" : "text-fg-3"}`}>
                  {line.gapCountry > 0 ? tpl(report?.partial ? d.reinforce_seen : d.reinforce_country, { n: f.n(line.gapCountry) }) : left > 0 ? tpl(d.reinforce_left, { n: f.n(left) }) : d.reinforce_covers}
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </Panel>
  );
}
