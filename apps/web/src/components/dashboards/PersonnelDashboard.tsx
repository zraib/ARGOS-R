"use client";

// ============================================================================
// IRIS — tableau de bord du Personnel : que peut-on former, qui faut-il relever ?
//
// Les équipes que les personnes libres permettent, et le métier qui manque ;
// la disponibilité dans le temps ; depuis quand chacun est engagé ; où sont les
// métiers. La recherche nominative a son onglet, une ligne y mène.
// ============================================================================

import { useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SERIE } from "@/components/charts/palette";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { HeatMatrix } from "@/components/charts/HeatMatrix";
import { ScarceSkillsPanel, StackedRows, useCategoryRows } from "@/components/annuaire/PeopleCharts";
import { DashGrid, DashPanel, FILL, SPAN } from "@/components/dashboards/DashPanel";
import { EngagementFlowPanel } from "@/components/dashboards/EngagementFlowPanel";
import { TrendPanel } from "@/components/dashboards/TrendPanel";
import { TeamsSchema } from "@/components/dashboards/TeamsSchema";
import { pick } from "@/lib/dashboards/history";
import { fatigueBands, formableTeams, peopleMatrix, reliefWithin } from "@/lib/dashboards/personnel";
import { peopleKpis, personEngagements } from "@/lib/annuaire";
import { NO_PEOPLE_FILTER, availabilityByCategory, scarceSkills, type PeopleDirectoryView, type PeopleFilter } from "@/lib/registres";
import { HOLDER_KINDS, PERSON_CATEGORIES, type PersonCategory } from "@/lib/roster";

const SOON = 4;

export function PersonnelDashboard({ dir, onFind }: { dir: PeopleDirectoryView; onFind: (filter: PeopleFilter) => void }) {
  const m = useModules();
  const d = m.tableaux;
  const p = d.pe;
  const r = m.capacite.roster;
  const kinds = m.registres.holder_kind;
  const { n } = useFormat();
  const categoryRows = useCategoryRows();
  const means = useArgos((s) => s.meansDir);
  const { people, open } = dir;
  const teams = useMemo(() => formableTeams(people, means?.vehicles ?? null), [people, means]);
  const kpi = useMemo(() => peopleKpis(people, open), [people, open]);
  const bands = useMemo(() => fatigueBands(open, dir.reliefHours), [open, dir.reliefHours]);
  const matrix = useMemo(() => peopleMatrix(people, PERSON_CATEGORIES), [people]);
  const scarce = useMemo(() => scarceSkills(people, 2, 8), [people]);
  const away = useMemo(() => personEngagements(open), [open]);
  const used = HOLDER_KINDS.filter((k) => matrix.some((x) => x.cells[k].total > 0));
  const gaps = matrix.filter((x) => x.all.free === 0).map((x) => r.category[x.category]);
  const engaged = bands.reduce((s, b) => s + b.people, 0);
  const byCategory = (category: string) => onFind({ ...NO_PEOPLE_FILTER, category: category as PersonCategory });
  const bandLabel = (b: (typeof bands)[number]) => (b.to === undefined ? tpl(p.fatigue.last, { a: n(b.from) }) : tpl(p.fatigue.band, { a: n(b.from), b: n(b.to) }));

  return (
    <DashGrid>
      <DashPanel title={p.teams.title} className={SPAN.full} insight={p.teams.insight}>
        <TeamsSchema teams={teams} />
      </DashPanel>

      {!dir.restricted && (
        <TrendPanel
          title={p.trend.title}
          className={SPAN.large}
          unit="count"
          series={(x) => [
            { key: "available", label: p.trend.available, color: SERIE.nominal, values: pick(x, (v) => v.people?.available) },
            { key: "deployed", label: p.trend.deployed, color: SERIE.info, dash: "7 3", values: pick(x, (v) => v.people?.deployed) },
            { key: "off", label: p.trend.off, color: SERIE.neutre, dash: "2 3", values: pick(x, (v) => (v.people ? v.people.rest + v.people.unavailable : null)) },
          ]}
          insight={tpl(p.trend.insight, { n: n(kpi.engaged) })}
          height={250}
        />
      )}
      <DashPanel
        title={p.fatigue.title}
        className={dir.restricted ? SPAN.full : SPAN.small}
        insight={tpl(p.fatigue.insight, { n: n(kpi.relief), k: n(reliefWithin(open, dir.reliefHours, SOON) - kpi.relief) })}
        empty={engaged === 0 && p.fatigue.empty}
        table={{ headers: [p.fatigue.title, p.fatigue.people], rows: bands.map((b) => ({ key: String(b.from), cells: [bandLabel(b), n(b.people)] })) }}
      >
        <ColumnChart
          label={p.fatigue.title}
          parts={[{ key: "people", label: p.fatigue.people, fill: "bg-sec" }]}
          columns={bands.map((b, i) => ({ key: String(b.from), label: bandLabel(b), values: { people: b.people }, fill: b.due ? "bg-danger-500" : i === bands.length - 2 ? "bg-amber-500" : undefined }))}
          height={230}
        />
      </DashPanel>

      <DashPanel title={p.matrix.title} className={SPAN.large} insight={gaps.length > 0 ? tpl(p.matrix.insight_gap, { list: gaps.join(", ") }) : p.matrix.insight}>
        <HeatMatrix
          caption={p.matrix.title}
          corner={p.matrix.category}
          columns={[...used.map((k) => ({ key: k, label: kinds[k] })), ...(used.length > 1 ? [{ key: "all", label: p.matrix.all }] : [])]}
          onRow={byCategory}
          rowAction={(category) => tpl(m.annuaire.show_category, { category })}
          rows={matrix.map((x) => ({
            key: x.category,
            label: r.category[x.category],
            cells: [
              ...used.map((k) => {
                const c = x.cells[k];
                if (c.total === 0) return null;
                return {
                  text: tpl("{a}/{b}", { a: n(c.free), b: n(c.total) }),
                  signal: used.length === 1 && c.free === 0 ? ("crit" as const) : undefined,
                  level: c.free / Math.max(1, ...matrix.flatMap((y) => used.map((z) => y.cells[z].free))),
                  title: tpl(p.matrix.cell, { cat: r.category[x.category], kind: kinds[k], free: n(c.free), total: n(c.total) }),
                };
              }),
              { text: tpl("{a}/{b}", { a: n(x.all.free), b: n(x.all.total) }), signal: x.all.free === 0 ? ("crit" as const) : undefined },
            ],
          }))}
        />
      </DashPanel>
      <div className={`${SPAN.small} ${FILL}`}>
        <ScarceSkillsPanel skills={scarce} onFind={(skill) => onFind({ ...NO_PEOPLE_FILTER, q: skill })} />
      </div>

      <div className={`${SPAN.half} ${FILL}`}>
        <StackedRows title={m.annuaire.ch_availability} rows={categoryRows(availabilityByCategory(people, PERSON_CATEGORIES))} onSelect={byCategory} selectLabel={(category) => tpl(m.annuaire.show_category, { category })} />
      </div>
      <EngagementFlowPanel title={p.flow.title} className={SPAN.half} open={away} insight={(a, k) => tpl(p.flow.insight, { n: n(a), k: n(k) })} empty={p.flow.empty} />
    </DashGrid>
  );
}
