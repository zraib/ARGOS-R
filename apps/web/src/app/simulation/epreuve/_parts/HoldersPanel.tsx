"use client";

import { useRouter } from "next/navigation";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useOpens } from "@/lib/useNavContext";
import { Panel } from "@/components/ui/Panel";
import { BulletRows } from "@/components/charts/BulletRows";
import { useScenarioWords } from "@/components/scenarios/words";
import { holderHref, holdersOf, townNote, type TrialReport } from "@/lib/trial";

/**
 * Où sont les moyens de la région : pour chaque besoin demandé, les moyens qui
 * y répondent, les mieux pourvus d'abord. La jauge dit quelle part du besoin
 * un moyen couvre à lui seul ; son nom ouvre sa fiche quand le compte la lit.
 */
export function HoldersPanel({ report, className }: { report: TrialReport | null; className: string }) {
  const d = useModules().simu.trial;
  const w = useScenarioWords();
  const f = useFormat();
  const opens = useOpens();
  const router = useRouter();
  const needs = report ? holdersOf(report) : [];

  return (
    <Panel title={d.holders} subtitle={needs.length > 0 ? d.holders_hint : undefined} className={className}>
      {needs.length === 0 ? (
        <p className="text-[13px] leading-snug text-fg-2">{d.holders_start}</p>
      ) : (
        <div className="flex flex-col gap-5">
          {needs.map(({ line, holders, rest }) => {
            const first = holders[0];
            const open = first && opens(holderHref(first)) ? (id: string) => router.push(holderHref({ kind: first.kind, id })) : undefined;
            return (
              <section key={line.key} className="flex flex-col gap-2">
                <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] font-semibold text-fg">
                  {w.need(line.key)}
                  <span className="text-xs font-normal tabular-nums text-fg-3">{tpl(d.holders_free, { n: f.n(line.region), need: f.n(line.need) })}</span>
                </h3>
                {holders.length === 0 ? (
                  <p className="text-[13px] leading-snug text-fg-2">{d.holders_none}</p>
                ) : (
                  <BulletRows
                    label={w.need(line.key)}
                    rows={holders.map((h) => ({
                      key: h.id,
                      label: h.name,
                      pct: (h.free / line.need) * 100,
                      signal: h.free >= line.need ? "ok" : "info",
                      value: line.key === "units" ? d.ready : f.n(h.free),
                      sub: townNote(h),
                    }))}
                    onOpen={open}
                    openLabel={(name) => tpl(d.open_record, { name })}
                  />
                )}
                {rest > 0 && <p className="text-xs leading-snug text-fg-3">{tpl(d.holders_rest, { n: f.n(rest) })}</p>}
              </section>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
