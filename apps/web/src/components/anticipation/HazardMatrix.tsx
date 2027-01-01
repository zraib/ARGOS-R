"use client";

import { useRouter } from "next/navigation";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { HAZARD_ICONS } from "@/lib/icons";
import { forecastHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { HAZARDS, headline, type HazardKind, type RegionWatch, type WatchView } from "@/lib/anticipation/vigilance";

/** Région par région : le plus haut niveau de chaque aléa et la valeur qui le fait. */
export function HazardMatrix({ view }: { view: WatchView }) {
  const v = useModules().veille;
  const d = v.matrix;
  const w = useVigilance();
  const { n } = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const top = headline(view.regions);
  const long = (date: string) => w.dayLong(date, view.days[0]);

  const cellOf = (r: RegionWatch, hazard: HazardKind): HeatCell => {
    const h = r.hazards.find((x) => x.hazard === hazard);
    const words = { region: r.region, hazard: w.low(w.hazard(hazard)), level: w.low(w.level(h?.level ?? null)) };
    if (!h || h.level === null) return { text: "–", title: tpl(d.cell_plain, words) };
    if (!h.peak || h.level === 1) return { text: "·", title: tpl(d.cell_plain, words) };
    const value = w.value(h.peak) ?? w.level(h.level);
    return {
      text: w.level(h.level),
      sub: w.value(h.peak) ?? undefined,
      signal: LEVEL_SIGNAL[h.level],
      title: tpl(h.peak.site ? d.cell_site : d.cell, { ...words, value, province: h.peak.province, site: h.peak.site ?? "", day: long(h.peak.date) }),
    };
  };

  return (
    <DashPanel
      title={d.title}
      className={SPAN.wide}
      insight={
        top
          ? tpl(d.insight, { region: top.region.region, hazard: w.low(w.hazard(top.hazard.hazard)), level: w.low(w.level(top.hazard.level)), value: w.value(top.peak) ?? top.peak.province, day: long(top.peak.date) })
          : w.calm(d.calm, view.regions)
      }
    >
      <div className="flex flex-col gap-2">
        <HeatMatrix
          caption={d.title}
          corner={v.region}
          columns={HAZARDS.map((h) => ({
            key: h,
            title: w.hazard(h),
            label: (
              <span className="inline-flex flex-col items-center gap-1">
                <Icon path={HAZARD_ICONS[h]} size={15} className="text-sec" />
                {w.hazard(h)}
              </span>
            ),
          }))}
          rows={view.regions.map((r) => ({ key: r.region, label: r.region, sub: tpl(d.people, { n: n(r.population) }), cells: HAZARDS.map((h) => cellOf(r, h)) }))}
          onRow={view.regions.every((r) => opens(forecastHref(r.region))) ? (region) => router.push(forecastHref(region)) : undefined}
          rowAction={(name) => tpl(d.open, { name })}
        />
        <p className="text-[11px] leading-snug text-fg-3">{d.note}</p>
      </div>
    </DashPanel>
  );
}
