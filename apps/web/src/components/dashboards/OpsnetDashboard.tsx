"use client";

// ============================================================================
// IRIS — tableau de bord d'OPSnet : qu'est-ce qui peut partir ?
//
// L'effectif prêt et comment il fond ; quelles unités sont grandes ET prêtes ;
// quelles aptitudes n'ont plus personne ; ce que chaque corps tient encore ;
// où sont les unités, et sur quelles opérations elles sont engagées.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { DISPO_FILL, dispoLabel } from "@/lib/helpers";
import { corpsLabel, corpsOf } from "@/lib/corps";
import { SERIE } from "@/components/charts/palette";
import { QuadrantChart } from "@/components/charts/QuadrantChart";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { StackBars } from "@/components/charts/StackBars";
import { BulletRows } from "@/components/charts/BulletRows";
import { readinessSignal } from "@/components/console/signal";
import { DISPO_SIGNAL } from "@/components/entites/UnitRecord";
import { DashGrid, DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { EngagementFlowPanel } from "@/components/dashboards/EngagementFlowPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { SitesPanel } from "@/components/dashboards/SitesPanel";
import { SIGNAL_STROKE, useOpenIncidents } from "@/components/dashboards/parts";
import { useUnitSites } from "@/components/dashboards/sites";
import { pick } from "@/lib/dashboards/history";
import { READINESS_LOW, READINESS_OK, capabilityCoverage, strengthByCorps, uncovered, weakest } from "@/lib/dashboards/unites";

const DISPOS = ["ready", "standby", "deployed"] as const;

export function OpsnetDashboard({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useDict();
  const m = useModules();
  const d = m.tableaux;
  const o = d.op;
  const k = m.console;
  const caps = m.conduite.dispatch.caps;
  const { n, pct } = useFormat();
  const units = useArgos((s) => s.units);
  const board = useArgos((s) => s.engagementsBoard);
  const incidents = useOpenIncidents();
  const sites = useUnitSites(units);
  const coverage = useMemo(() => capabilityCoverage(units), [units]);
  const corps = useMemo(() => strengthByCorps(units), [units]);
  const low = useMemo(() => weakest(units), [units]);
  const engaged = useMemo(() => (board?.open ?? []).filter((e) => e.holderKind === "unit"), [board]);
  const gaps = uncovered(coverage.rows);
  const sizes = units.map((u) => u.eff).sort((a, b) => a - b);
  const biggest = sizes[sizes.length - 1] ?? 1;
  // Les plus grandes unités portent leur nom : ce sont elles qu'on cherche.
  const named = new Set([...units].sort((a, b) => b.eff - a.eff).slice(0, 5).map((u) => u.id));
  const parts = DISPOS.map((x) => ({ key: x, label: o.trend[x], fill: DISPO_FILL[x] }));

  return (
    <DashGrid>
      <TrendPanel
        title={o.trend.title}
        className={SPAN.large}
        unit="count"
        series={(r) => [
          { key: "ready", label: o.trend.ready, color: SERIE.nominal, values: pick(r, (x) => x.units?.ready) },
          { key: "deployed", label: o.trend.deployed, color: SERIE.info, dash: "7 3", values: pick(r, (x) => x.units?.deployed) },
          { key: "standby", label: o.trend.standby, color: SERIE.tendu, dash: "2 3", values: pick(r, (x) => x.units?.standby) },
        ]}
        insight={tpl(o.trend.insight, { n: n(units.filter((u) => u.dispo === "ready").reduce((s, u) => s + u.eff, 0)) })}
        height={280}
      />
      <DashPanel
        title={o.readiness.title}
        className={SPAN.small}
        insight={tpl(o.readiness.insight, { p: pct(READINESS_LOW), n: n(units.filter((u) => u.readiness < READINESS_LOW).length) })}
        empty={units.length === 0 && o.readiness.empty}
        table={{
          headers: [o.readiness.title, o.readiness.x, o.readiness.y, d.col_state],
          rows: units.map((u) => ({ key: u.id, cells: [u.nom, pct(u.readiness), n(u.eff), dispoLabel(u.dispo, t)], onOpen: () => onOpen(u.id) })),
        }}
      >
        <QuadrantChart
          label={o.readiness.title}
          points={units.map((u) => ({
            id: u.id,
            label: u.nom,
            x: u.readiness,
            y: u.eff,
            size: u.eff,
            color: SIGNAL_STROKE[DISPO_SIGNAL[u.dispo]],
            named: named.has(u.id),
            facts: [
              { label: d.col_state, value: dispoLabel(u.dispo, t) },
              { label: k.corps_label, value: corpsLabel(corpsOf(u), k).long },
            ],
          }))}
          xLabel={o.readiness.x}
          yLabel={o.readiness.y}
          yMax={biggest * 1.12}
          xCut={READINESS_LOW}
          // La médiane : la moitié haute des effectifs, celle qui pèse dans un engagement.
          yCut={sizes[Math.floor(sizes.length / 2)] ?? 0}
          zone={{ x: "below", y: "above", color: SIGNAL_STROKE.warn, label: o.readiness.zone }}
          legend={DISPOS.map((x) => ({ label: dispoLabel(x, t), color: SIGNAL_STROKE[DISPO_SIGNAL[x]] }))}
          formatX={(v) => pct(v)}
          formatY={(v) => n(Math.round(v))}
          onOpen={onOpen}
          height={280}
        />
      </DashPanel>

      <DashPanel
        title={o.caps.title}
        className={SPAN.large}
        insight={gaps.length > 0 ? tpl(o.caps.insight_gap, { list: gaps.map((g) => caps[g]).join(", ") }) : o.caps.insight_ok}
        empty={coverage.rows.length === 0 && o.caps.empty}
      >
        <div className="flex flex-col gap-2">
          <HeatMatrix
            caption={o.caps.title}
            corner={o.caps.capability}
            columns={[
              ...coverage.corps.map((c) => ({ key: c, label: corpsLabel(c, k).short, title: corpsLabel(c, k).long })),
              { key: "all", label: o.caps.all },
              { key: "strength", label: o.caps.strength },
            ]}
            rows={coverage.rows.map((r) => ({
              key: r.capability,
              label: caps[r.capability],
              cells: [
                ...coverage.corps.map((c) => {
                  const cell = r.byCorps[c];
                  if (!cell || cell.units === 0) return null;
                  return {
                    text: tpl("{a}/{b}", { a: n(cell.ready), b: n(cell.units) }),
                    level: cell.ready / Math.max(1, ...coverage.rows.flatMap((x) => coverage.corps.map((y) => x.byCorps[y]?.ready ?? 0))),
                    title: tpl(o.caps.cell, { cap: caps[r.capability], corps: corpsLabel(c, k).long, ready: n(cell.ready), units: n(cell.units) }),
                  };
                }),
                { text: tpl("{a}/{b}", { a: n(r.ready), b: n(r.units) }), signal: r.ready === 0 ? ("crit" as const) : undefined },
                { text: n(r.strength), signal: r.ready === 0 ? ("crit" as const) : undefined },
              ],
            }))}
          />
          <p className="text-[11px] leading-snug text-fg-3">{o.caps.note}</p>
        </div>
      </DashPanel>
      <SitesPanel title={o.map.title} className={SPAN.small} sites={sites} sizeLabel={o.map.size} incidents={incidents} onOpen={onOpen} height={320} />

      <DashPanel
        title={o.corps.title}
        className={SPAN.half}
        insight={tpl(o.corps.insight, { n: n(units.reduce((s, u) => s + u.eff, 0)) })}
        empty={corps.length === 0 && o.readiness.empty}
        table={{
          headers: [k.corps_label, ...parts.map((p) => p.label), d.col_total],
          rows: corps.map((c) => ({ key: c.corps, cells: [corpsLabel(c.corps, k).long, ...DISPOS.map((x) => n(c.strength[x])), n(DISPOS.reduce((s, x) => s + c.strength[x], 0))] })),
        }}
      >
        <StackBars label={o.corps.title} parts={parts} rows={corps.map((c) => ({ key: c.corps, label: corpsLabel(c.corps, k).long, values: c.strength }))} />
      </DashPanel>
      <DashPanel title={o.weakest.title} className={SPAN.half} insight={low.some((u) => u.readiness < READINESS_OK) ? o.weakest.insight : tpl(o.weakest.fine, { p: pct(READINESS_OK) })} empty={low.length === 0 && o.weakest.empty}>
        <BulletRows
          label={o.weakest.title}
          marks={[{ at: READINESS_OK, label: `${o.readiness.x} ${pct(READINESS_OK)}` }]}
          onOpen={onOpen}
          openLabel={(name) => tpl(d.open, { name })}
          rows={low.map((u) => ({
            key: u.id,
            label: u.nom,
            sub: tpl(o.weakest.sub, { city: u.ville, n: n(u.eff) }),
            pct: u.readiness,
            signal: readinessSignal(u.readiness),
            value: pct(u.readiness),
            note: dispoLabel(u.dispo, t),
          }))}
        />
      </DashPanel>

      {board && (
        <EngagementFlowPanel
          title={o.flow.title}
          className={SPAN.full}
          open={engaged}
          max={9}
          insight={(a, k) => tpl(d.ov.flow.insight, { n: n(a), k: n(k) })}
          empty={o.flow.empty}
          onHolder={onOpen}
        />
      )}
    </DashGrid>
  );
}
