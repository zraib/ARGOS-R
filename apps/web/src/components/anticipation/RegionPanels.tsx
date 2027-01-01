"use client";

// ============================================================================
// IRIS — une région : ce qui l'attend, et ce qu'elle a pour y faire face
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { HAZARD_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { SIGNAL_FILL, SIGNAL_TEXT, loadSignal, type Signal } from "@/components/console/signal";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { FULL, TIGHT } from "@/lib/dashboards/synthese";
import { headline, type HazardOutlook, type Level, type RegionWatch } from "@/lib/anticipation/vigilance";

/** Aléa par aléa, jour par jour ; la valeur est écrite sur son jour de pointe. */
export function HazardDays({ region, days }: { region: RegionWatch; days: readonly string[] }) {
  const v = useModules().veille;
  const d = v.forecast.hazards;
  const w = useVigilance();
  const top = headline([region]);

  const cellOf = (h: HazardOutlook, i: number): HeatCell => {
    const level = (h.days[i] ?? null) as Level | null;
    const title = `${w.hazard(h.hazard)}, ${w.dayLong(days[i], days[0])} : ${w.low(w.level(level))}`;
    if (level === null) return { text: "–", title };
    if (level === 1) return { text: "·", title };
    const peak = h.peak?.date === days[i] ? w.value(h.peak) : null;
    return { text: w.level(level), sub: peak ?? undefined, signal: LEVEL_SIGNAL[level], title: peak ? `${title}, ${peak}, ${h.peak!.site ?? h.peak!.province}` : title };
  };

  return (
    <DashPanel
      title={tpl(d.title, { region: region.region })}
      className={SPAN.large}
      insight={
        top
          ? tpl(d.insight, { hazard: w.hazard(top.hazard.hazard), level: w.low(w.level(top.hazard.level as Level)), value: w.value(top.peak) ?? "", where: top.peak.site ?? top.peak.province, day: w.dayLong(top.peak.date, days[0]) })
          : w.calm(d.calm, [region])
      }
    >
      <div className="flex flex-col gap-2">
        <HeatMatrix
          caption={tpl(d.title, { region: region.region })}
          corner={v.map.alerts}
          columns={days.map((x, i) => ({ key: x, label: w.day(x, i), title: w.dayLong(x, days[0]) }))}
          rows={region.hazards.map((h) => ({ key: h.hazard, label: w.hazard(h.hazard), cells: days.map((_, i) => cellOf(h, i)) }))}
        />
        <p className="text-[11px] leading-snug text-fg-3">{d.note}</p>
      </div>
    </DashPanel>
  );
}

interface Mean {
  key: string;
  label: string;
  free: number;
  total: number;
  sub: string;
  href: string;
}

const ROW = "grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-2.5";
const OPEN = `${ROW} hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2`;

/** Les unités, les lits et les abris de la région, puis le plan de chaque aléa annoncé. */
export function MeansPanel({ region }: { region: RegionWatch }) {
  const v = useModules().veille;
  const d = v.forecast.means;
  const w = useVigilance();
  const { n } = useFormat();
  const { units, hospitals, shelters } = region.means;
  const means: Mean[] = [
    ...(units ? [{ key: "units", label: d.units, free: units.ready, total: units.total, sub: tpl(d.units_sub, { n: n(units.readyMen) }), href: HREF.opsnet }] : []),
    ...(hospitals ? [{ key: "beds", label: d.beds, free: hospitals.free, total: hospitals.beds, sub: tpl(d.beds_sub, { d: n(hospitals.declared), t: n(hospitals.sites) }), href: HREF.hospitals }] : []),
    ...(shelters ? [{ key: "shelters", label: d.shelters, free: shelters.free, total: shelters.places, sub: tpl(d.shelters_sub, { n: n(shelters.sites) }), href: HREF.shelters }] : []),
  ];
  // La jauge montre ce qui reste ; sa couleur suit l'occupation, comme dans Capacité.
  const signalOf = (m: Mean): Signal => (m.total === 0 || m.free === 0 ? "crit" : m.key === "units" ? "ok" : loadSignal(100 - (100 * m.free) / m.total, FULL, TIGHT));

  return (
    <DashPanel title={d.title} className={`${SPAN.small} [&>div]:p-0`}>
      {means.length === 0 && !region.cover ? (
        <p className="p-4 text-[13px] text-fg-2">{d.nothing}</p>
      ) : (
        <>
          <ul className="divide-y divide-line/70">
            {means.map((m) => {
              const signal = signalOf(m);
              return (
                <li key={m.key}>
                  <ScreenLink href={m.href} className={OPEN} text={ROW}>
                    <span className="min-w-0">
                      <span className="block text-[13px] text-fg">{m.label}</span>
                      <span className="block text-[11px] text-fg-3">{m.sub}</span>
                    </span>
                    <span className={`text-sm font-semibold tabular-nums ${signal === "ok" ? "text-fg" : SIGNAL_TEXT[signal]}`}>{m.total === 0 ? n(0) : tpl(d.of, { f: n(m.free), t: n(m.total) })}</span>
                    <span className="relative col-span-2 h-1.5 rounded-full bg-surface-3" aria-hidden>
                      <span className={`absolute inset-y-0 start-0 rounded-full ${SIGNAL_FILL[signal]}`} style={{ width: `${m.total === 0 ? 0 : (100 * m.free) / m.total}%` }} />
                    </span>
                  </ScreenLink>
                </li>
              );
            })}
          </ul>
          {region.cover && (
            <div className="border-t border-line">
              <h3 className="surtitre px-4 pt-3">{d.plans}</h3>
              {region.cover.length === 0 ? (
                <p className="px-4 py-2.5 text-[13px] text-fg-2">{w.calm(d.plans_none, [region])}</p>
              ) : (
                <ul className="divide-y divide-line/70">
                  {region.cover.map((c) => {
                    const plan = c.plans[0];
                    const signal: Signal = !plan ? "crit" : plan.triggered ? "info" : "warn";
                    return (
                      <li key={c.hazard}>
                        <ScreenLink href={HREF.plans} className={OPEN} text={ROW}>
                          <span className="flex min-w-0 items-start gap-2.5">
                            <Icon path={HAZARD_ICONS[c.hazard]} size={16} className="mt-0.5 shrink-0 text-sec" />
                            <span className="min-w-0">
                              <span className="block text-[13px] text-fg">{w.hazard(c.hazard)}</span>
                              <span className={`block text-xs ${SIGNAL_TEXT[signal]}`}>{!plan ? d.plan_missing : plan.triggered ? d.plan_on : d.plan_ready}</span>
                              {plan && <span dir="auto" className="block text-xs text-fg-3 [text-align:match-parent]">{plan.name}</span>}
                            </span>
                          </span>
                          <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="shrink-0 text-fg-3 rtl:rotate-180" />
                        </ScreenLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </DashPanel>
  );
}
