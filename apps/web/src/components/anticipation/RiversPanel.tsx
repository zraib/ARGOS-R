"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { BandChart } from "@/components/charts/BandChart";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { levelSignal, useVigilance } from "@/components/anticipation/parts";
import { bands, byThreat, peakOf, type River } from "@/lib/anticipation/forecast";
import type { Level, RegionForecastView } from "@/lib/anticipation/vigilance";
import { HREF } from "@/lib/nav";

/** Un petit graphique par oued suivi, chacun à l'échelle de ses propres seuils. */
export function RiversPanel({ view, read }: { view: RegionForecastView; /** Les débits ont été lus au moins une fois. */ read: boolean }) {
  const v = useModules().veille;
  const d = v.forecast.rivers;
  const w = useVigilance();
  const { n } = useFormat();
  const rivers = byThreat(view.rivers);
  const today = view.days[0];
  const value = (r: River, x: number) => w.value({ measure: "discharge", value: x, unit: r.unit === "unknown" ? undefined : r.unit })!;
  const num = (x: number) => n(x, { maximumFractionDigits: x < 10 ? 1 : 0 });
  const top = rivers[0];
  const peak = top && peakOf(top);

  return (
    <DashPanel
      title={d.title}
      className={SPAN.full}
      empty={rivers.length === 0 && (read ? d.empty : d.unread)}
      insight={top && peak && ((peak.level ?? 1) > 1 ? tpl(d.insight, { site: top.site, value: value(top, peak.value), day: w.dayLong(peak.date, today) }) : d.calm)}
      table={{
        headers: [v.source.rivers, v.province, ...view.days.map((x, i) => w.day(x, i))],
        rows: rivers.map((r) => ({ key: r.id, cells: [r.site, r.province, ...view.days.map((day) => { const x = r.days.find((e) => e.date === day); return x ? value(r, x.value) : "—"; })] })),
      }}
    >
      <div className="flex flex-col gap-3">
        <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
          {rivers.map((r) => {
            const p = peakOf(r);
            return (
              <li key={r.id} className="flex min-w-0 flex-col gap-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span dir="auto" className="min-w-0 truncate text-[13px] font-medium text-fg [text-align:match-parent]" title={r.site}>{r.site}</span>
                  <span className={`shrink-0 text-xs font-semibold ${SIGNAL_TEXT[levelSignal((p?.level ?? null) as Level | null)]}`}>{w.level((p?.level ?? null) as Level | null)}</span>
                </span>
                <span className="text-[11px] tabular-nums text-fg-3">{p ? tpl(d.peak, { value: value(r, p.value), day: w.dayLong(p.date, today) }) : v.unknown}</span>
                <BandChart
                  label={r.site}
                  days={r.days.map((x, i) => w.day(x.date, i))}
                  titles={r.days.map((x) => w.dayLong(x.date, today))}
                  lines={[{ key: r.id, label: r.site, values: r.days.map((x) => x.value), main: true }]}
                  scale={bands(r.days.map((x) => x.value), r.steps, true)}
                  levels={w.level}
                  format={num}
                  height={170}
                />
                <span className="text-[11px] tabular-nums text-fg-3">{r.steps ? tpl(d.steps, { y: num(r.steps.yellow), o: num(r.steps.orange), r: r.steps.red === null ? "—" : value(r, r.steps.red) }) : d.no_steps}</span>
                {/* De la prévision à l'hypothèse : le simulateur de crue part de cette station, et propose son pic prévu comme débit. */}
                <ScreenLink href={`${HREF.simFlood}?station=${encodeURIComponent(r.id)}`} className="btn-discret cible-tactile self-start px-0 text-xs text-accent hover:text-accent">
                  {d.simulate}
                </ScreenLink>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] leading-snug text-fg-3">{d.note}</p>
      </div>
    </DashPanel>
  );
}
