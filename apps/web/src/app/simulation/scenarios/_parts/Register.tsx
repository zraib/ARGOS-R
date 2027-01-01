"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MONO, TD_MUTED } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { STATUS_TONE, useScenarioWords } from "@/components/scenarios/words";
import { NO_FILTER, filterScenarios, gapsOf, hasToll, type Scenario, type ScenariosFilter } from "@/lib/scenarios";

/** Tous les scénarios, cherchés et filtrés ; les filtres viennent des panneaux et se retirent ici. */
export function Register({ scenarios, filter, onFilter, onOpen, onCreate }: { scenarios: readonly Scenario[]; filter: ScenariosFilter; onFilter: (f: ScenariosFilter) => void; onOpen: (id: string) => void; /** Absent : ce compte n'inscrit pas de scénario. */ onCreate?: () => void }) {
  const m = useModules();
  const d = m.simu.scen;
  const w = useScenarioWords();
  const f = useFormat();
  const rows = filterScenarios(scenarios, filter);
  const chips = [
    ...(filter.status !== "all" ? [{ key: "status", label: d.status[filter.status], off: { status: "all" as const } }] : []),
    ...(filter.hazard ? [{ key: "hazard", label: w.hazard(filter.hazard), off: { hazard: null } }] : []),
    ...(filter.region ? [{ key: "region", label: filter.region, off: { region: null } }] : []),
  ];

  /** Ce que l'épreuve dit d'un scénario, en un mot : rien sans bilan, une coche quand il tient. */
  const trial = (s: Scenario) => {
    if (!hasToll(s.toll)) return <span className="text-fg-3">—</span>;
    const gaps = gapsOf(s);
    if (gaps.length === 0) return <Icon path={UI_ICONS.check} size={14} className="inline text-emerald-700 dark:text-emerald-400" aria-label={d.trial_holds} />;
    return <span className="whitespace-nowrap font-semibold text-amber-800 dark:text-amber-400" title={tpl(d.trial_region_gap, { n: f.n(gaps.length) })}>{tpl(d.trial_gaps_n, { n: f.n(gaps.length) })}</span>;
  };

  return (
    <section id="registre" aria-label={d.register} className="flex scroll-mt-4 flex-col gap-3 lg:col-span-12">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-fg">{d.register}</h2>
        <span className="text-xs tabular-nums text-fg-3" aria-live="polite">{tpl(d.count, { n: f.n(rows.length), total: f.n(scenarios.length) })}</span>
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-label={tpl(d.filter_off, { what: c.label })}
            className="cible-tactile inline-flex h-8 items-center gap-1.5 rounded-full border border-sec/60 bg-sec/10 px-3 text-[13px] font-medium text-fg"
            onClick={() => onFilter({ ...filter, ...c.off })}
          >
            {c.label}
            <Icon path={UI_ICONS.close} size={12} strokeWidth={2.4} />
          </button>
        ))}
        <div className="ms-auto flex w-full items-center gap-2 sm:w-auto">
          {/* `text-base` sous `md` : en dessous de 16 px, iOS zoome à la mise au point du champ. */}
          <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              type="search"
              className="input-champ min-h-[40px] py-2 ps-9 text-base max-lg:min-h-[44px] md:text-sm"
              placeholder={m.common.search}
              aria-label={d.search_label}
              value={filter.query}
              onChange={(e) => onFilter({ ...filter, query: e.target.value })}
            />
          </div>
          {onCreate && (
            <button type="button" className="btn-primaire shrink-0 text-sm max-lg:min-h-[44px]" onClick={onCreate}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {d.new}
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState carte label={scenarios.length > 0 ? (filter.hazard && filter.region ? d.none_covers : d.none_match) : onCreate ? tpl(d.empty_create, { action: d.new }) : d.empty}>
          {scenarios.length > 0 && (
            <div className="mt-3">
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => onFilter(NO_FILTER)}>{d.reset}</button>
            </div>
          )}
        </EmptyState>
      ) : (
        <>
          {/* Tableau à partir de `md` ; en dessous, une carte par scénario. */}
          <div className="hidden md:block">
            <Table caption={d.register} headers={[d.ref, d.col_name, d.col_hazard, d.col_place, d.col_toll, d.col_result, d.col_trial, m.common.status]}>
              {rows.map((s) => (
                <tr key={s.id} className={TR}>
                  <td className={`${TD_MONO} whitespace-nowrap`}>{s.id}</td>
                  <td className={TD}>
                    <button type="button" className="cible-tactile text-start font-semibold text-fg hover:underline focus-visible:outline focus-visible:outline-2" onClick={() => onOpen(s.id)}><bdi>{s.name}</bdi></button>
                  </td>
                  <td className={TD_MUTED}>{w.hazard(s.hazard)}</td>
                  <td className={TD_MUTED}><bdi>{w.place(s)}</bdi></td>
                  <td className={TD_MUTED}><bdi>{w.toll(s.toll)}</bdi></td>
                  <td className={TD_MUTED}>{s.result ? w.model(s.result.model) : <span className="text-fg-3">{d.result_none}</span>}</td>
                  <td className={`${TD} text-[13px]`}>{trial(s)}</td>
                  <td className={TD}><Pill tone={STATUS_TONE[s.status]} label={w.status(s.status)} /></td>
                </tr>
              ))}
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((s) => (
              <li key={s.id}>
                <button type="button" className="carte flex w-full flex-col gap-2 p-3.5 text-start" onClick={() => onOpen(s.id)}>
                  <span className="flex w-full items-start justify-between gap-3">
                    <span dir="auto" className="min-w-0 break-words text-sm font-semibold leading-snug text-fg [text-align:match-parent]">{s.name}</span>
                    <span className="shrink-0"><Pill tone={STATUS_TONE[s.status]} label={w.status(s.status)} size="sm" /></span>
                  </span>
                  <span className="text-xs leading-snug text-fg-2">{w.hazard(s.hazard)} · <bdi>{w.place(s)}</bdi></span>
                  <span className="flex w-full flex-wrap justify-between gap-x-3 border-t border-line pt-2 text-xs tabular-nums text-fg-2">
                    <span className="font-mono">{s.id}</span>
                    <span><bdi>{w.toll(s.toll)}</bdi></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
