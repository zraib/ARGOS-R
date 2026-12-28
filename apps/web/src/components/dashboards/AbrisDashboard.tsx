"use client";

// ============================================================================
// IRIS — tableau de bord des Abris : combien de places, et que faut-il livrer ?
//
// Les hébergés face à la capacité ; qui demande quoi, abri par abri ; chaque
// site vu de dessus, rempli de ses places prises ; où l'encadrement ne suit
// pas ; ce qu'il faut aux hébergés du jour. Le recensement par âge garde sa
// place : il dit pour qui on livre.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SERIE, SERIE_CAPACITE } from "@/components/charts/palette";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { BulletRows } from "@/components/charts/BulletRows";
import { NIVEAU_SIGNAL, SUPPLY_SIGNAL } from "@/components/abris/signals";
import { NetworkComposition } from "@/components/abris/NetworkComposition";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { ShelterPlans } from "@/components/dashboards/ShelterPlans";
import { SitesPanel } from "@/components/dashboards/SitesPanel";
import { useOpenIncidents } from "@/components/dashboards/parts";
import { useShelterSites } from "@/components/dashboards/sites";
import { pick } from "@/lib/dashboards/history";
import { needsMatrix, shelterRows } from "@/lib/dashboards/abris";
import { networkReading } from "@/lib/entites";

/** La piste vaut trois fois le requis : on voit le manque et la marge. */
const STAFF_TRACK = 3;

export function AbrisDashboard({ onOpen }: { onOpen: (id: string) => void }) {
  const m = useModules();
  const d = m.tableaux;
  const a = d.ab;
  const sh = m.shelters;
  const need = m.console.needs.items;
  const { n } = useFormat();
  const shelters = useArgos((s) => s.catalog.shelters);
  const incidents = useOpenIncidents();
  const sites = useShelterSites(shelters);
  const net = useMemo(() => networkReading(shelters), [shelters]);
  const all = useMemo(() => shelterRows(shelters), [shelters]);
  const rows = all.filter((r) => r.shelter.occupants > 0);
  const needs = useMemo(() => needsMatrix(shelters), [shelters]);
  const open = (name: string) => tpl(d.open, { name });
  const water = (v: number) => n(v, { maximumFractionDigits: 1 });
  const supply = { ok: sh.sup_ok, low: sh.sup_low, critical: sh.sup_critical };
  // Le manque d'encadrants d'abord : c'est la ligne qu'on vient lire.
  const staff = [...rows].sort((x, y) => y.needs.staffShort - x.needs.staffShort || x.shelter.nom.localeCompare(y.shelter.nom, "fr"));

  return (
    <DashGrid>
      <TrendPanel
        title={a.trend.title}
        className={SPAN.large}
        unit="count"
        series={(r) => [
          { key: "occupants", label: a.trend.occupants, color: SERIE_CAPACITE.shelters, values: pick(r, (x) => x.shelters?.used) },
          { key: "capacity", label: a.trend.capacity, color: SERIE.neutre, dash: "7 3", values: pick(r, (x) => x.shelters?.total) },
        ]}
        insight={tpl(a.trend.insight, { n: n(net.placesLeft) })}
        height={300}
      />
      <SitesPanel title={a.map.title} className={SPAN.small} sites={sites} sizeLabel={a.map.size} incidents={incidents} onOpen={onOpen} height={300} />

      <DashPanel
        title={a.needs.title}
        className={SPAN.full}
        insight={needs.columns.length > 0 && tpl(a.needs.insight, { need: need[needs.columns[0].need], n: n(needs.columns[0].shelters) })}
        empty={needs.columns.length === 0 && a.needs.empty}
      >
        <HeatMatrix
          caption={a.needs.title}
          corner={a.needs.shelter}
          columns={needs.columns.map((c) => ({ key: c.need, label: need[c.need] }))}
          onRow={onOpen}
          rowAction={open}
          rows={needs.rows.map(({ shelter, needs: asked }) => ({
            key: shelter.id,
            label: shelter.nom,
            sub: supply[shelter.supplies],
            cells: needs.columns.map((c) =>
              asked.has(c.need) ? { text: a.needs.asked, signal: SUPPLY_SIGNAL[shelter.supplies] === "ok" ? "info" : SUPPLY_SIGNAL[shelter.supplies], title: tpl(a.needs.cell, { shelter: shelter.nom, need: need[c.need] }) } : null,
            ),
          }))}
          footer={{ key: "all", label: a.needs.asking, cells: needs.columns.map((c) => ({ text: n(c.shelters) })) }}
        />
      </DashPanel>

      <ShelterPlans rows={all} className={SPAN.full} />

      <DashPanel title={a.staff.title} className={SPAN.small} insight={tpl(a.staff.insight, { n: n(net.needs.staffShort) })} empty={rows.length === 0 && a.staff.empty}>
        <BulletRows
          label={a.staff.title}
          marks={[{ at: 100 / STAFF_TRACK, label: a.staff.ok }]}
          onOpen={onOpen}
          openLabel={open}
          rows={staff.map(({ shelter, reading, needs: x }) => ({
            key: shelter.id,
            label: shelter.nom,
            sub: tpl(a.staff.sub, { s: n(reading.staff), n: n(x.staffNeeded) }),
            pct: (100 * reading.staff) / Math.max(1, x.staffNeeded) / STAFF_TRACK,
            signal: NIVEAU_SIGNAL[reading.staffing.level],
            value: reading.staffing.ratio === null ? a.staff.none : tpl(a.staff.value, { n: n(reading.staffing.ratio) }),
            note: x.staffShort > 0 ? tpl(a.staff.short, { n: n(x.staffShort) }) : undefined,
          }))}
        />
      </DashPanel>
      <DashPanel
        title={a.daily.title}
        className={SPAN.large}
        insight={tpl(a.daily.insight, { p: n(net.occupants), w: tpl(m.entites.ab.need_water_value, { v: water(net.needs.waterM3) }), m: n(net.needs.meals) })}
        empty={rows.length === 0 && a.daily.empty}
      >
        <HeatMatrix
          caption={a.daily.title}
          corner={a.needs.shelter}
          columns={[
            { key: "water", label: a.daily.water },
            { key: "meals", label: a.daily.meals },
            { key: "toilets", label: a.daily.toilets },
            { key: "staff", label: a.daily.staff },
            { key: "supply", label: a.daily.supply },
          ]}
          onRow={onOpen}
          rowAction={open}
          rows={rows.map(({ shelter, needs: x }) => {
            const part = net.occupants > 0 ? shelter.occupants / Math.max(...rows.map((r) => r.shelter.occupants)) : 0;
            return {
              key: shelter.id,
              label: shelter.nom,
              cells: [
                { text: water(x.waterM3), level: part },
                { text: n(x.meals), level: part },
                { text: n(x.toilets), level: part },
                { text: n(x.staffNeeded), level: part },
                { text: supply[shelter.supplies], signal: SUPPLY_SIGNAL[shelter.supplies] },
              ],
            };
          })}
          footer={{ key: "all", label: a.daily.total, cells: [{ text: water(net.needs.waterM3) }, { text: n(net.needs.meals) }, { text: n(net.needs.toilets) }, { text: n(net.needs.staffNeeded) }, null] }}
        />
      </DashPanel>
      <div className={SPAN.full}>
        <NetworkComposition reading={net} />
      </div>
    </DashGrid>
  );
}
