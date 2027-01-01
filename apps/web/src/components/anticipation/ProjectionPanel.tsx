"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { FanChart } from "@/components/charts/FanChart";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { firstFull, useRate } from "@/components/anticipation/AheadPanel";
import type { ProjectionsView } from "@/lib/anticipation/vigilance";

/** Chaque capacité du pays : ce qui a été relevé, puis vingt-quatre heures au même rythme. */
export function ProjectionPanel({ view }: { view: ProjectionsView | null }) {
  const v = useModules().veille;
  const a = v.ahead;
  const d = v.forecast.ahead;
  const { n, pct, when } = useFormat();
  const rate = useRate();
  if (view && view.series.length === 0) return null;
  const known = (view?.series ?? []).filter((s) => s.projection);
  const first = firstFull(known);
  const share = (x: number, t: number) => pct(Math.round((100 * x) / Math.max(1, t)));

  return (
    <DashPanel
      title={d.title}
      className={SPAN.full}
      empty={!view ? v.loading : known.length === 0 && a.none}
      insight={first ? tpl(a.insight, { name: a.series[first.key], t: when(first.projection.fullAt!) }) : a.calm}
      table={{
        headers: [v.source_capacity, a.now, a.then, d.range, a.rate],
        rows: known.map((s) => {
          const p = s.projection!;
          const end = p.points[p.points.length - 1];
          return { key: s.key, cells: [a.series[s.key], `${n(p.used)} (${share(p.used, p.total)})`, `${n(end.value)} (${share(end.value, p.total)})`, `${n(end.low)} – ${n(end.high)}`, rate(p.perHour)] };
        }),
      }}
    >
      <div className="flex flex-col gap-3">
        <ul className="grid gap-x-6 gap-y-5 md:grid-cols-2">
          {known.map((s) => {
            const p = s.projection!;
            return (
              <li key={s.key} className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-[13px] font-medium text-fg">{a.series[s.key]}</span>
                  <span className={`text-xs ${p.fullAt ? `font-semibold ${SIGNAL_TEXT.crit}` : "text-fg-3"}`}>{p.fullAt ? tpl(a.full, { t: when(p.fullAt) }) : rate(p.perHour)}</span>
                </span>
                <FanChart
                  label={`${a.series[s.key]}, ${d.title}`}
                  past={s.past.map((x) => ({ t: Date.parse(x.at), value: x.used }))}
                  ahead={p.points.map((x) => ({ t: Date.parse(x.at), value: x.value, low: x.low, high: x.high }))}
                  total={p.total}
                  fullAt={p.fullAt ? Date.parse(p.fullAt) : null}
                  words={{ total: tpl(d.total, { n: n(p.total) }), now: a.now, used: d.used, range: d.range }}
                />
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] leading-snug text-fg-3">{d.note}</p>
      </div>
    </DashPanel>
  );
}
