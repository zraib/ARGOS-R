"use client";

// ============================================================================
// IRIS — où va chaque capacité : maintenant, puis dans vingt-quatre heures
//
// Une ligne par série que le compte lit : l'occupation du moment, celle que
// donne le rythme mesuré, et l'heure de saturation si elle tombe avant demain.
// Sans relevés suffisants, la ligne le dit au lieu de conclure.
// ============================================================================

import { useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Sparkline } from "@/components/charts/TrendChart";
import { SERIE } from "@/components/charts/palette";
import { SIGNAL_TEXT, loadSignal } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useWatchReading } from "@/components/anticipation/useWatch";
import { FULL, TIGHT } from "@/lib/dashboards/synthese";
import type { ProjectionsView } from "@/lib/anticipation/vigilance";

export const useProjections = () => useWatchReading<ProjectionsView>("projections", () => api.getProjections());

type Series = ProjectionsView["series"][number];

/** La première capacité qui sera pleine. */
export const firstFull = (series: readonly Series[]): (Series & { projection: NonNullable<Series["projection"]> }) | null =>
  (series.filter((s) => s.projection?.fullAt) as (Series & { projection: NonNullable<Series["projection"]> })[]).sort((a, b) => a.projection.fullAt!.localeCompare(b.projection.fullAt!))[0] ?? null;

export function useRate(): (perHour: number) => string {
  const a = useModules().veille.ahead;
  const { n } = useFormat();
  return (perHour) => {
    const rate = Math.abs(perHour);
    return rate < 0.05 ? a.rate_flat : tpl(perHour > 0 ? a.rate_up : a.rate_down, { n: n(rate, { maximumFractionDigits: 1 }) });
  };
}

export function AheadPanel({ view, className = SPAN.third }: { view: ProjectionsView | null; className?: string }) {
  const v = useModules().veille;
  const a = v.ahead;
  const { pct, when } = useFormat();
  const rate = useRate();
  const series = view?.series ?? [];
  // Un compte qui ne lit aucune capacité n'a pas ce panneau.
  if (view && series.length === 0) return null;
  const known = series.filter((s) => s.projection);
  const first = firstFull(series);
  return (
    <DashPanel
      title={a.title}
      className={className}
      insight={first ? tpl(a.insight, { name: a.series[first.key], t: when(first.projection.fullAt!) }) : known.length > 0 ? a.calm : undefined}
      empty={!view ? v.loading : known.length === 0 && a.none}
    >
      <ul className="flex flex-col divide-y divide-line/60">
        {series.map((s) => {
          const p = s.projection;
          const share = (x: number) => Math.round((100 * x) / Math.max(1, p?.total ?? 1));
          const end = p?.points[p.points.length - 1];
          const signal = end ? loadSignal(share(end.value), FULL, TIGHT) : "idle";
          return (
            <li key={s.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0">
              <span className="text-[13px] text-fg">{a.series[s.key]}</span>
              {p && end ? (
                <span className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xs text-fg-3">{pct(share(p.used))}</span>
                  <svg width={12} height={8} aria-hidden className="self-center text-fg-3 rtl:rotate-180"><path d="M0,4H8M7,1l4,3l-4,3" fill="none" stroke="currentColor" strokeWidth={1.25} /></svg>
                  <span className="sr-only">{a.then}</span>
                  <span className={`text-base font-semibold ${signal === "ok" ? "text-fg" : SIGNAL_TEXT[signal]}`}>{pct(share(end.value))}</span>
                </span>
              ) : (
                <span className="text-xs text-fg-3">{a.unknown}</span>
              )}
              {p && end && (
                <>
                  <span className="text-[11px] text-fg-3">{p.fullAt ? <span className={SIGNAL_TEXT.crit}>{tpl(a.full, { t: when(p.fullAt) })}</span> : rate(p.perHour)}</span>
                  <Sparkline values={[...s.past.map((x) => x.used), ...p.points.map((x) => x.value)]} color={SERIE.section} />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </DashPanel>
  );
}
