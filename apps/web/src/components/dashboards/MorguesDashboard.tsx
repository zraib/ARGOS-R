"use client";

// ============================================================================
// IRIS — tableau de bord des Morgues : rendre un nom, puis rendre le corps
//
// Le parcours d'identification et l'étape où l'on attend ; les prélèvements qui
// manquent encore ; les places, par région et par échelon ; de quel incident
// viennent les corps. Un corps restitué ne compte plus parmi les présents.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SERIE_CAPACITE } from "@/components/charts/palette";
import { StackBars } from "@/components/charts/StackBars";
import { BulletRows } from "@/components/charts/BulletRows";
import { PlacesByRegion, SitesByLevel } from "@/components/morgue/MorgueCharts";
import { MORGUE_LEVEL_ORDER, MORGUE_LOADS, morgueLoad, type MorgueLoad } from "@/components/morgue/morgueConsole";
import { useDuree } from "@/components/annuaire/PeopleCharts";
import { DashGrid, DashPanel, FILL, SPAN } from "@/components/dashboards/DashPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { SitesPanel } from "@/components/dashboards/SitesPanel";
import { IdentificationSteps } from "@/components/dashboards/IdentificationSteps";
import { useOpenIncidents } from "@/components/dashboards/parts";
import { useMorgueSites } from "@/components/dashboards/sites";
import { pick } from "@/lib/dashboards/history";
import { SAMPLES, bodiesByIncident, identificationFunnel, medianIdentification, sampleCoverage } from "@/lib/dashboards/morgues";
import { openMorgues } from "@/lib/dashboards/synthese";
import { levelOf, presentBodies } from "@/lib/morgue";
import type { DviStatus, MortuaryRecord } from "@/lib/types";

export function MorguesDashboard({ records, onOpen, onStatus }: { records: readonly MortuaryRecord[]; onOpen: (id: string) => void; onStatus: (status: DviStatus) => void }) {
  const m = useModules();
  const d = m.tableaux;
  const o = d.mo;
  const { n, pct } = useFormat();
  const duree = useDuree();
  const morgues = useArgos((s) => s.morgues);
  const incidents = useArgos((s) => s.incidents);
  const pins = useOpenIncidents();
  const sites = useMorgueSites(morgues, records);

  const open = useMemo(() => openMorgues(morgues).map((site) => ({ site, present: presentBodies(site, records) })), [morgues, records]);
  const present = open.reduce((s, x) => s + x.present, 0);
  const byRegion = useMemo(() => {
    const map = new Map<string, { present: number; free: number }>();
    for (const x of open) {
      const key = x.site.region ?? m.morgue.region_none;
      const cur = map.get(key) ?? { present: 0, free: 0 };
      map.set(key, { present: cur.present + x.present, free: cur.free + Math.max(0, x.site.capacity - x.present) });
    }
    return [...map.entries()].map(([region, v]) => ({ region, ...v })).sort((a, b) => b.present + b.free - (a.present + a.free));
  }, [open, m.morgue.region_none]);
  const byLevel = MORGUE_LEVEL_ORDER.map((level) => {
    const list = open.filter((x) => levelOf(x.site) === level);
    return { level, total: list.length, counts: Object.fromEntries(MORGUE_LOADS.map((l) => [l, list.filter((x) => morgueLoad(x.site, x.present) === l).length])) as Record<MorgueLoad, number> };
  }).filter((r) => r.total > 0);

  const funnel = useMemo(() => identificationFunnel(records), [records]);
  const median = useMemo(() => medianIdentification(records), [records]);
  const samples = useMemo(() => sampleCoverage(records), [records]);
  const origins = useMemo(() => bodiesByIncident(records), [records]);
  const incidentName = (id: string) => (id ? (incidents.find((i) => i.id === id)?.titre ?? id) : d.incident_none);
  const parts = [
    { key: "known", label: o.incidents.known, fill: "bg-emerald-500" },
    { key: "open", label: o.incidents.open, fill: "bg-amber-500" },
  ];

  return (
    <DashGrid>
      <DashPanel
        title={o.funnel.title}
        className={SPAN.full}
        insight={median ? tpl(o.funnel.insight, { h: duree(median.hours), n: n(median.cases) }) : tpl(o.funnel.insight_none, { n: n(records.length) })}
        empty={records.length === 0 && o.funnel.empty}
      >
        <IdentificationSteps steps={funnel} onSelect={onStatus} />
      </DashPanel>

      <TrendPanel
        title={o.trend.title}
        className={SPAN.large}
        unit="count"
        series={(r) => [{ key: "present", label: o.trend.present, color: SERIE_CAPACITE.morgues, values: pick(r, (x) => x.morgues?.used) }]}
        insight={tpl(o.trend.insight, { n: n(present) })}
        height={290}
      />
      <SitesPanel title={o.map.title} className={SPAN.small} sites={sites} sizeLabel={o.map.size} incidents={pins} onOpen={onOpen} height={260} />

      <DashPanel title={o.samples.title} className={SPAN.half} insight={tpl(o.samples.insight, { n: n(samples.open), k: n(samples.none) })} empty={samples.open === 0 && o.samples.none}>
        <BulletRows
          label={o.samples.title}
          rows={SAMPLES.map((s) => {
            const done = samples.bySample[s];
            const share = Math.round((100 * done) / Math.max(1, samples.open));
            return { key: s, label: o.samples.items[s], pct: share, signal: share >= 100 ? ("ok" as const) : share > 0 ? ("warn" as const) : ("crit" as const), value: tpl(d.of, { a: n(done), b: n(samples.open) }), note: pct(share) };
          })}
        />
      </DashPanel>
      <DashPanel
        title={o.incidents.title}
        className={SPAN.half}
        insight={origins.some((x) => !x.incidentId) && tpl(o.incidents.insight, { n: n(origins.find((x) => !x.incidentId)?.present ?? 0) })}
        empty={origins.length === 0 && o.incidents.empty}
        table={{
          headers: [o.incidents.title, o.incidents.known, o.incidents.open, d.col_total],
          rows: origins.map((x) => ({ key: x.incidentId || "@", cells: [incidentName(x.incidentId), n(x.present - x.open), n(x.open), n(x.present)] })),
        }}
      >
        <StackBars label={o.incidents.title} parts={parts} rows={origins.map((x) => ({ key: x.incidentId || "@", label: incidentName(x.incidentId), values: { known: x.present - x.open, open: x.open } }))} />
      </DashPanel>

      <div className={`${SPAN.half} ${FILL}`}>
        <PlacesByRegion rows={byRegion} />
      </div>
      <div className={`${SPAN.half} ${FILL}`}>
        <SitesByLevel rows={byLevel} />
      </div>
    </DashGrid>
  );
}
