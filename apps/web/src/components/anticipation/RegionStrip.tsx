"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { SPAN } from "@/components/dashboards/DashPanel";
import { levelSignal, useVigilance } from "@/components/anticipation/parts";
import { WeekStrip } from "@/components/anticipation/WeekStrip";
import { ACT_LEVEL, regionsFrom, type Level, type WatchView } from "@/lib/anticipation/vigilance";

/** Les douze régions, chacune avec sa semaine ; celle qu'on ouvre décide du reste de la page. */
export function RegionStrip({ view, region, onPick }: { view: WatchView; region: string; onPick: (region: string) => void }) {
  const v = useModules().veille;
  const d = v.forecast;
  const w = useVigilance();
  const { n } = useFormat();
  const high = regionsFrom(view.regions, ACT_LEVEL).length;
  return (
    <Panel title={d.strip} subtitle={tpl(d.strip_insight, { region, n: n(high), t: n(view.regions.length) })} className={SPAN.full}>
      <div className="flex flex-col gap-2.5">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {view.regions.map((r) => {
            const on = r.region === region;
            return (
              <li key={r.region}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick(r.region)}
                  className={`flex h-full min-h-[44px] w-full flex-col justify-between gap-2 rounded-lg border p-2.5 text-start transition-colors focus-visible:outline focus-visible:outline-2 ${on ? "border-sec bg-sec/10" : "border-line hover:bg-surface-2"}`}
                >
                  <span dir="auto" className="text-xs font-medium leading-snug text-fg [text-align:match-parent]">{r.region}</span>
                  <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className={`whitespace-nowrap text-[11px] font-semibold ${SIGNAL_TEXT[levelSignal(r.level as Level | null)]}`}>{w.level(r.level as Level | null)}</span>
                    <WeekStrip days={r.days as (Level | null)[]} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] leading-snug text-fg-3">{d.strip_note}</p>
      </div>
    </Panel>
  );
}
