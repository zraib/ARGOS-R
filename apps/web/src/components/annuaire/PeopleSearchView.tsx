"use client";

// ============================================================================
// IRIS — écran Personnel, volet « Recherche »
//
// Toutes les personnes inscrites dans les unités, établissements de santé,
// abris et sites mortuaires que le compte lit. La recherche (saisie avec
// suggestions, filtres à compteurs) et la liste ; entre les deux, repliée,
// l'analyse de l'effectif retenu, qui suit la recherche : on tape
// « réanimation » et l'on voit combien sont libres, où sont partis les autres,
// et quelle entité les tient. Les chiffres de la station sont dans le bandeau
// de l'écran et son tableau de bord. La page tient le filtre : le bandeau
// ouvre la recherche dessus.
// ============================================================================

import { useDeferredValue, useId, useMemo, type Dispatch, type SetStateAction } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, LABEL } from "@/app/administration/_parts/AdminUI";
import { Compteur, useNombre } from "@/components/opsnet/OpsnetParts";
import { HOLDER_KINDS, PERSON_CATEGORIES, type HolderKind, type PersonCategory } from "@/lib/roster";
import { NO_PEOPLE_FILTER, availabilityByCategory, filterPeople, type PeopleDirectoryView, type PeopleFilter } from "@/lib/registres";
import {
  PEOPLE_STATUS_FILTERS,
  applySuggestion,
  categoryCounts,
  engagementIncidents,
  hasFacet,
  holderKindCounts,
  holdersWithPeople,
  staffByHolderKind,
  statusCounts,
  type PeopleStatusFilter,
} from "@/lib/annuaire";
import { PeopleSearchBox } from "@/components/annuaire/PeopleSearchBox";
import { PeopleResults } from "@/components/annuaire/PeopleResults";
import { EngagedByIncident, StackedRows, useCategoryRows } from "@/components/annuaire/PeopleCharts";
import { DashDisclosure } from "@/components/dashboards/DashPanel";

export function PeopleSearchView({
  dir,
  filter: f,
  onFilter: setF,
  onOpen,
}: {
  dir: PeopleDirectoryView;
  filter: PeopleFilter;
  onFilter: Dispatch<SetStateAction<PeopleFilter>>;
  onOpen: (id: string) => void;
}) {
  const m = useModules();
  const a = m.annuaire;
  const d = m.registres;
  const r = m.capacite.roster;
  const nombre = useNombre();
  const uid = useId();
  const categoryRows = useCategoryRows();
  // La saisie reste vive ; la liste et les graphes suivent un pas derrière.
  const q = useDeferredValue(f.q);
  const filtre = useMemo(() => ({ ...f, q }), [f, q]);

  const people = dir.people;
  const holders = useMemo(() => holdersWithPeople(people, f.holderKind), [people, f.holderKind]);
  const rows = useMemo(() => filterPeople(people, filtre), [people, filtre]);
  const sCounts = useMemo(() => statusCounts(people, filtre), [people, filtre]);
  const cCounts = useMemo(() => categoryCounts(people, filtre, PERSON_CATEGORIES), [people, filtre]);
  const kCounts = useMemo(() => holderKindCounts(people, filtre), [people, filtre]);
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

      {/* Les graphes de la sélection : ils suivent les filtres, et chacun bascule en tableau. */}
      <DashDisclosure title={a.analysis}>
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          <StackedRows
            title={a.ch_availability}
            rows={parCategorie}
            onSelect={(key) => set({ category: key as PersonCategory })}
            selectLabel={(label) => tpl(a.show_category, { category: label })}
          />
          <EngagedByIncident rows={parIncident} />
          <StackedRows title={a.ch_kinds} rows={parNature} onSelect={(key) => set({ holderKind: key as HolderKind, holder: "all" })} />
        </div>
        <p className="text-xs leading-snug text-fg-3">{a.analysis_sub} {a.leg_other_hint}</p>
      </DashDisclosure>

      <section aria-label={a.results} className="min-w-0">
        <PeopleResults rows={rows} people={people} resetKey={resetKey} total={people.length} restricted={dir.restricted} canAssign={dir.canAssign} canRelease={dir.canRelease} onOpen={onOpen} />
      </section>
    </div>
  );
}
