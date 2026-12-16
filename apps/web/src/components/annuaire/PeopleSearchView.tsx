"use client";

// ============================================================================
// IRIS — écran Personnel, volet « Recherche »
//
// Toutes les personnes inscrites dans les unités, établissements de santé,
// abris et sites mortuaires que le compte lit. En tête, les chiffres qui
// décident d'un engagement (libres, engagés, relèves dues, compétences
// rares) ; puis la recherche (saisie avec suggestions, filtres à compteurs)
// et la liste ; à côté, l'analyse de l'effectif retenu, qui suit la
// recherche : on tape « réanimation » et l'on voit aussitôt combien sont
// libres, où sont partis les autres, et quelle entité les tient.
// ============================================================================

import { useDeferredValue, useId, useMemo, useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { StatTile } from "@/components/ui/StatTile";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Icon } from "@/components/ui/Icon";
import { KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { FIELD, LABEL } from "@/app/administration/_parts/AdminUI";
import { Compteur, useNombre } from "@/components/opsnet/OpsnetParts";
import { HOLDER_KINDS, PERSON_CATEGORIES, type HolderKind, type PersonCategory } from "@/lib/roster";
import { NO_PEOPLE_FILTER, availabilityByCategory, filterPeople, scarceSkills, type PeopleDirectoryView, type PeopleFilter } from "@/lib/registres";
import {
  PEOPLE_STATUS_FILTERS,
  applySuggestion,
  categoryCounts,
  engagementIncidents,
  hasFacet,
  holderKindCounts,
  holdersWithPeople,
  peopleKpis,
  staffByHolderKind,
  statusCounts,
  type PeopleStatusFilter,
} from "@/lib/annuaire";
import { PeopleSearchBox } from "@/components/annuaire/PeopleSearchBox";
import { PeopleResults } from "@/components/annuaire/PeopleResults";
import { EngagedByIncident, ScarceSkillsPanel, StackedRows, useCategoryRows } from "@/components/annuaire/PeopleCharts";

export function PeopleSearchView({ dir, onOpen }: { dir: PeopleDirectoryView; onOpen: (id: string) => void }) {
  const m = useModules();
  const a = m.annuaire;
  const d = m.registres;
  const r = m.capacite.roster;
  const nombre = useNombre();
  const { pct } = useFormat();
  const uid = useId();
  const categoryRows = useCategoryRows();
  const [f, setF] = useState<PeopleFilter>(NO_PEOPLE_FILTER);
  // La saisie reste vive ; la liste et les graphes suivent un pas derrière.
  const q = useDeferredValue(f.q);
  const filtre = useMemo(() => ({ ...f, q }), [f, q]);

  const people = dir.people;
  const kpi = useMemo(() => peopleKpis(people, dir.open), [people, dir.open]);
  const holders = useMemo(() => holdersWithPeople(people, f.holderKind), [people, f.holderKind]);
  const nHolders = useMemo(() => holdersWithPeople(people).length, [people]);
  const rows = useMemo(() => filterPeople(people, filtre), [people, filtre]);
  const sCounts = useMemo(() => statusCounts(people, filtre), [people, filtre]);
  const cCounts = useMemo(() => categoryCounts(people, filtre, PERSON_CATEGORIES), [people, filtre]);
  const kCounts = useMemo(() => holderKindCounts(people, filtre), [people, filtre]);
  const scarce = useMemo(() => scarceSkills(people, 2, 8), [people]);
  const parCategorie = useMemo(() => categoryRows(availabilityByCategory(rows, PERSON_CATEGORIES)), [rows, categoryRows]);
  const parNature = useMemo(
    () => staffByHolderKind(rows).map((x) => ({ key: x.kind, label: d.holder_kind[x.kind], free: x.free, engaged: x.engaged, other: x.other, total: x.total })),
    [rows, d.holder_kind],
  );
  const parIncident = useMemo(() => {
    const ids = new Set(rows.map((p) => p.id));
    return engagementIncidents(dir.open.filter((e) => ids.has(e.resourceId))).map((g) => ({ incidentId: g.id, label: g.label, people: g.n, relief: g.relief }));
  }, [rows, dir.open]);

  const set = (patch: Partial<PeopleFilter>) => setF((cur) => ({ ...cur, ...patch }));
  const statusOptions: SegmentedOption<PeopleStatusFilter>[] = PEOPLE_STATUS_FILTERS.map((s) => ({ value: s, label: a.status[s], count: sCounts[s] }));
  const resetKey = JSON.stringify(filtre);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatTile label={a.kpi_people} value={nombre(kpi.total)} icon={KPI_ICONS.personnel} tint="gray" sub={tpl(a.kpi_people_sub, { n: nombre(nHolders) })} />
        <StatTile label={a.kpi_free} value={nombre(kpi.free)} icon={UI_ICONS.check} tint="green" sub={tpl(a.kpi_free_sub, { p: pct(kpi.total ? Math.round((100 * kpi.free) / kpi.total) : 0) })} />
        <StatTile
          label={a.kpi_engaged}
          value={nombre(kpi.engaged)}
          icon={UI_ICONS.target}
          tint="blue"
          sub={kpi.stale > 0 ? tpl(a.kpi_engaged_sub, { n: nombre(kpi.stale) }) : undefined}
        />
        <StatTile label={a.kpi_relief} value={nombre(kpi.relief)} icon={UI_ICONS.clock} tint={kpi.relief > 0 ? "amber" : "gray"} sub={tpl(a.kpi_relief_sub, { h: nombre(dir.reliefHours) })} />
        <StatTile label={a.kpi_scarce} value={nombre(kpi.exhausted)} icon={UI_ICONS.alert} tint={kpi.exhausted > 0 ? "danger" : "gray"} sub={a.kpi_scarce_sub} />
      </div>

      <section aria-label={a.filters} className="carte flex flex-col gap-3 p-3 sm:p-4">
        <PeopleSearchBox people={people} value={f.q} onChange={(v) => set({ q: v })} onPick={(s) => setF((cur) => applySuggestion(cur, s, people))} />
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={statusOptions} value={f.status as PeopleStatusFilter} onChange={(s) => set({ status: s })} label={a.f_status} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor={`${uid}-cat`} className={LABEL}>{a.f_category}</label>
            <select id={`${uid}-cat`} className={FIELD} value={f.category} onChange={(e) => set({ category: e.target.value as PersonCategory | "all" })}>
              <option value="all">{a.all_categories}</option>
              {PERSON_CATEGORIES.map((c) => (
                <option key={c} value={c}>{`${r.category[c]} (${nombre(cCounts[c])})`}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-kind`} className={LABEL}>{a.f_holder_kind}</label>
            <select id={`${uid}-kind`} className={FIELD} value={f.holderKind} onChange={(e) => set({ holderKind: e.target.value as HolderKind | "all", holder: "all" })}>
              <option value="all">{a.all_kinds}</option>
              {HOLDER_KINDS.map((k) => (
                <option key={k} value={k}>{`${d.holder_kind[k]} (${nombre(kCounts[k])})`}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-holder`} className={LABEL}>{a.f_holder}</label>
            <select id={`${uid}-holder`} className={FIELD} value={f.holder} onChange={(e) => set({ holder: e.target.value })}>
              <option value="all">{a.all_holders}</option>
              {holders.map((h) => (
                <option key={h.key} value={h.key}>{`${h.name}${h.city ? ` — ${h.city}` : ""} (${nombre(h.n)})`}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {(hasFacet(f) || f.q) && (
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setF(NO_PEOPLE_FILTER)}>
              <Icon path={UI_ICONS.refresh} size={14} />
              {a.reset_filters}
            </button>
          )}
          <Compteur n={rows.length} total={people.length} />
        </div>
      </section>

      {/* Les graphes au-dessus des résultats, comme dans Moyens et équipement :
          ils suivent les filtres, et chacun bascule en tableau. */}
      <section aria-label={a.analysis} className="flex flex-col gap-2">
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 2xl:grid-cols-4">
          <StackedRows
            title={a.ch_availability}
            rows={parCategorie}
            onSelect={(key) => set({ category: key as PersonCategory })}
            selectLabel={(label) => tpl(a.show_category, { category: label })}
          />
          <EngagedByIncident rows={parIncident} />
          <StackedRows title={a.ch_kinds} rows={parNature} onSelect={(key) => set({ holderKind: key as HolderKind, holder: "all" })} />
          <ScarceSkillsPanel skills={scarce} onFind={(skill) => setF({ ...NO_PEOPLE_FILTER, q: skill })} />
        </div>
        <p className="text-xs leading-snug text-fg-3">{a.analysis_sub} {a.leg_other_hint}</p>
      </section>

      <section aria-label={a.results} className="min-w-0">
        <PeopleResults rows={rows} people={people} resetKey={resetKey} total={people.length} restricted={dir.restricted} canAssign={dir.canAssign} canRelease={dir.canRelease} onOpen={onOpen} />
      </section>
    </div>
  );
}
