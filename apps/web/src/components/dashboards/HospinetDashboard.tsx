"use client";

// ============================================================================
// IRIS — tableau de bord d'Hospinet : le réseau de soins tient-il ?
//
// Comment évoluent les lits et la réanimation ; quels établissements sont sous
// pression sur les DEUX ; où, région par région ; et où orienter les patients
// qui arrivent. La synthèse rédigée et l'occupation par service suivent.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { QuadrantChart } from "@/components/charts/QuadrantChart";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { BulletRows } from "@/components/charts/BulletRows";
import { HospinetIAPanel } from "@/components/health/HospinetIAPanel";
import { LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { SitesPanel } from "@/components/dashboards/SitesPanel";
import { LEVEL_SIGNAL } from "@/components/dashboards/CareChain";
import { SIGNAL_STROKE, useDelta, useLoadThresholds, useOpenIncidents } from "@/components/dashboards/parts";
import { useHospitalSites } from "@/components/dashboards/sites";
import { occupancyChanges, occupancySeries } from "@/components/dashboards/occupancy";
import { careRegions, fieldRows, pressurePoints, receivers } from "@/lib/dashboards/soins";
import { FULL, TIGHT, levelOf } from "@/lib/dashboards/synthese";
import type { LoadKey } from "@/lib/dashboards/history";
import { HOSPITAL_LOADS, assignableBeds, freeIcu, hospitalLoad, hospitalOccupancy, loadOfOccupancy } from "@/lib/soins";

const KEYS: readonly LoadKey[] = ["beds", "icu", "field"];

export function HospinetDashboard({ onOpen, onField }: { onOpen: (id: string) => void; onField: (id: string) => void }) {
  const m = useModules();
  const d = m.tableaux;
  const h = d.ho;
  const net = m.soins.net;
  const etat = m.capacite.etat;
  const { n, pct } = useFormat();
  const delta = useDelta();
  const hospitals = useArgos((s) => s.hospitals);
  const fields = useArgos((s) => s.fieldHosps);
  const thresholds = useLoadThresholds();
  const incidents = useOpenIncidents();
  const sites = useHospitalSites(hospitals);
  const points = useMemo(() => pressurePoints(hospitals), [hospitals]);
  const regions = useMemo(() => careRegions(hospitals, h.regions.none), [hospitals, h]);
  const targets = useMemo(() => receivers(hospitals), [hospitals]);
  const camps = useMemo(() => fieldRows(fields), [fields]);
  const critical = points.filter((p) => p.beds >= FULL && p.icu >= FULL);
  const named = new Set(points.slice(0, 3).map((p) => p.hospital.id));
  const marks = [
    { at: TIGHT, label: `${etat.tendu} ${pct(TIGHT)}` },
    { at: FULL, label: `${etat.critique} ${pct(FULL)}` },
  ];
  const load = (value: number | null): HeatCell | null => {
    if (value === null) return null;
    const level = levelOf(value);
    return { text: pct(value), level: value / 100, signal: level === "ok" ? undefined : LEVEL_SIGNAL[level] };
  };

  return (
    <div className="flex flex-col gap-4">
      <DashGrid>
        <TrendPanel
          title={h.trend}
          className={SPAN.large}
          unit="pct"
          thresholds={thresholds}
          series={(r) => occupancySeries(r, KEYS, d.ov.trend)}
          insight={(r) => {
            const list = occupancyChanges(r, KEYS).map((c) => `${d.ov.trend[c.key]} ${delta(c.points, "points")}`);
            return list.length > 0 && tpl(d.since_day, { list: list.join(", ") });
          }}
          height={280}
        />
        <DashPanel
          title={h.pressure.title}
          className={SPAN.small}
          insight={tpl(h.pressure.insight, { n: n(critical.length) })}
          empty={points.length === 0 && h.pressure.empty}
          table={{
            headers: [h.pressure.title, h.pressure.x, h.pressure.y, net.stat_free_beds, net.stat_icu_free],
            rows: points.map(({ hospital, beds, icu }) => ({
              key: hospital.id,
              cells: [hospital.nom, pct(beds), pct(icu), n(assignableBeds(hospital) ?? 0), n(freeIcu(hospital) ?? 0)],
              onOpen: () => onOpen(hospital.id),
            })),
          }}
        >
          <QuadrantChart
            label={h.pressure.title}
            points={points.map(({ hospital, beds, icu }) => ({
              id: hospital.id,
              label: hospital.nom,
              x: beds,
              y: icu,
              size: hospital.lits,
              color: SIGNAL_STROKE[LOAD_SIGNAL[hospitalLoad(hospital)]],
              named: named.has(hospital.id),
              facts: [
                { label: net.stat_free_beds, value: n(assignableBeds(hospital) ?? 0) },
                { label: net.stat_icu_free, value: n(freeIcu(hospital) ?? 0) },
              ],
            }))}
            xLabel={h.pressure.x}
            yLabel={h.pressure.y}
            xCut={FULL}
            yCut={FULL}
            zone={{ x: "above", y: "above", color: SIGNAL_STROKE.crit, label: h.pressure.zone }}
            legend={HOSPITAL_LOADS.filter((x) => points.some((p) => hospitalLoad(p.hospital) === x)).map((x) => ({ label: net.load[x], color: SIGNAL_STROKE[LOAD_SIGNAL[x]] }))}
            formatX={(v) => pct(v)}
            formatY={(v) => pct(v)}
            onOpen={onOpen}
            height={280}
          />
        </DashPanel>

        <DashPanel title={h.regions.title} className={SPAN.large} insight={tpl(h.regions.insight, { n: n(regions.filter((r) => r.icu > 0 && r.icuFree === 0).length) })}>
          <HeatMatrix
            caption={h.regions.title}
            corner={d.ov.regions.region}
            columns={[
              { key: "occ", label: h.regions.occupancy },
              { key: "free", label: h.regions.free },
              { key: "icu", label: h.regions.icu },
              { key: "icuFree", label: h.regions.icu_free },
              { key: "sat", label: h.regions.saturated },
            ]}
            rows={regions.map((r) => ({
              key: r.region,
              label: r.region,
              cells: [
                load(r.occupancy),
                r.beds > 0 ? { text: n(r.free) } : null,
                load(r.icuOccupancy),
                r.icu > 0 ? { text: n(r.icuFree), signal: r.icuFree === 0 ? "crit" : undefined } : null,
                r.declared > 0 ? { text: n(r.saturated), signal: r.saturated > 0 ? "crit" : undefined } : null,
              ],
            }))}
          />
        </DashPanel>
        <SitesPanel title={h.map.title} className={SPAN.small} sites={sites} sizeLabel={h.map.size} incidents={incidents} onOpen={onOpen} height={340} />

        <DashPanel title={h.margin.title} className={SPAN.half} insight={h.margin.insight} empty={targets.length === 0 && h.margin.empty}>
          <BulletRows
            label={h.margin.title}
            marks={marks}
            onOpen={onOpen}
            openLabel={(name) => tpl(d.open, { name })}
            rows={targets.map((x) => ({
              key: x.id,
              label: x.nom,
              sub: [x.ville, x.region].filter(Boolean).join(" · "),
              pct: hospitalOccupancy(x) ?? 0,
              signal: LOAD_SIGNAL[hospitalLoad(x)],
              value: tpl(h.margin.value, { n: n(assignableBeds(x) ?? 0) }),
              note: tpl(h.margin.note, { n: n(freeIcu(x) ?? 0) }),
            }))}
          />
        </DashPanel>
        <DashPanel
          title={h.field.title}
          className={SPAN.half}
          insight={tpl(h.field.insight, { n: n(camps.reduce((s, c) => s + c.free, 0)), c: n(camps.reduce((s, c) => s + c.field.cap, 0)) })}
          empty={camps.length === 0 && h.field.empty}
        >
          <BulletRows
            label={h.field.title}
            marks={marks}
            onOpen={onField}
            openLabel={(name) => tpl(d.open, { name })}
            rows={camps.map((c) => ({
              key: c.field.id,
              label: c.field.nom,
              sub: tpl(net.gauge_sub, { occ: n(c.field.occ), beds: n(c.field.cap) }),
              pct: c.pct,
              signal: LOAD_SIGNAL[loadOfOccupancy(c.pct)],
              value: pct(c.pct),
              note: tpl(h.field.free, { n: n(c.free) }),
            }))}
          />
        </DashPanel>
      </DashGrid>
      <HospinetIAPanel />
    </div>
  );
}
