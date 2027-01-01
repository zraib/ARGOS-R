"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { forecastHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { Segmented } from "@/components/ui/Segmented";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useOpenIncidents } from "@/components/dashboards/parts";
import { VigilanceMap, type MapProvince } from "@/components/anticipation/VigilanceMap";
import { useVigilance } from "@/components/anticipation/parts";
import { ACT_LEVEL, HAZARDS, LEVELS, levelAt, provinceLevel, type HazardKind, type Level, type WatchView } from "@/lib/anticipation/vigilance";

/** La carte, pour un jour et un aléa choisis ; un clic ouvre la prévision de la région. */
export function MapPanel({ view }: { view: WatchView }) {
  const v = useModules().veille;
  const d = v.map;
  const w = useVigilance();
  const { n } = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const incidents = useOpenIncidents();
  const [day, setDay] = useState<number | null>(null);
  const [hazard, setHazard] = useState<HazardKind | null>(null);

  const rows = useMemo(() => {
    const regions = new Map(view.regions.map((r) => [r.region, r]));
    return view.provinces.map((p) => ({ p, level: provinceLevel(p, regions.get(p.region), hazard, day) as Level | null }));
  }, [view, hazard, day]);

  const alertsOf = (p: (typeof rows)[number]["p"]) =>
    p.alerts
      .filter((a) => hazard === null || a.hazard === hazard)
      .map((a) => ({ hazard: a.hazard, level: levelAt(a.days, day) }))
      .filter((a) => (a.level ?? 1) > 1)
      .sort((a, b) => b.level! - a.level!);

  const provinces: MapProvince[] = rows.map(({ p, level }) => ({
    key: p.province,
    region: p.region,
    ll: p.ll,
    level,
    facts: [{ label: d.level, value: w.level(level) }, ...alertsOf(p).map((a) => ({ label: w.hazard(a.hazard), value: w.level(a.level) }))],
  }));

  const when = day === null ? d.week : day === 0 ? v.today_long : tpl(d.on, { day: w.dayLong(view.days[day], view.days[0]) });
  const at = (min: Level) => rows.filter((r) => (r.level ?? 0) >= min);
  const exposed = [...new Set([...at(ACT_LEVEL)].sort((a, b) => b.level! - a.level!).map((r) => r.p.region))];
  const head = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const insight =
    exposed.length > 0
      ? tpl(d.exposed, { when, list: exposed.join(", ") })
      : rows.every((r) => r.level === null)
        ? tpl(d.nothing, { when: head(when) })
        : at(2).length > 0
          ? tpl(d.some, { when: head(when), n: n(at(2).length) })
          : tpl(d.calm, { when: head(when) });

  const open = (region: string) => opens(forecastHref(region)) && router.push(forecastHref(region));

  return (
    <DashPanel
      title={d.title}
      className={SPAN.large}
      insight={insight}
      table={{
        headers: [v.province, v.region, d.level, d.alerts],
        rows: [...rows]
          .sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || a.p.province.localeCompare(b.p.province))
          .map(({ p, level }) => ({ key: p.province, cells: [p.province, p.region, w.level(level), alertsOf(p).map((a) => w.hazard(a.hazard)).join(", ") || "—"], onOpen: () => open(p.region) })),
      }}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Segmented
            label={v.day_choice}
            value={day === null ? "all" : `${day}`}
            onChange={(x) => setDay(x === "all" ? null : Number(x))}
            options={[{ value: "all", label: v.week }, ...view.days.map((x, i) => ({ value: `${i}`, label: w.day(x, i) }))]}
          />
          <Segmented<HazardKind | "all">
            label={v.hazard_choice}
            value={hazard ?? "all"}
            onChange={(x) => setHazard(x === "all" ? null : x)}
            options={[{ value: "all", label: v.all_hazards }, ...HAZARDS.map((h) => ({ value: h, label: w.hazard(h) }))]}
          />
        </div>
        <VigilanceMap
          label={d.label}
          provinces={provinces}
          legend={[...LEVELS.map((l) => ({ level: l, label: w.level(l) })), ...(rows.some((r) => r.level === null) ? [{ level: null, label: v.unknown }] : [])]}
          incidents={incidents}
          incidentLabel={d.operation}
          onOpen={open}
        />
        <p className="text-[11px] leading-snug text-fg-3">{d.note}</p>
      </div>
    </DashPanel>
  );
}
