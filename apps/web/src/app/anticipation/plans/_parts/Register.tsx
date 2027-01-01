"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MONO, TD_MUTED } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { STATUS_TONE, usePlanWords } from "@/components/plans/words";
import { dayDate } from "@/lib/anticipation/vigilance";
import { NO_FILTER, filterPlans, reviewDue, type Plan, type PlansFilter } from "@/lib/plans";

/** Tous les plans, cherchés et filtrés ; les filtres viennent du schéma et de la matrice, et se retirent ici. */
export function Register({ plans, filter, onFilter, onOpen, onCreate, today }: { plans: readonly Plan[]; filter: PlansFilter; onFilter: (f: PlansFilter) => void; onOpen: (id: string) => void; /** Absent : ce compte n'inscrit pas de plan. */ onCreate?: () => void; today: string }) {
  const m = useModules();
  const a = m.anticipation.plans;
  const w = usePlanWords();
  const f = useFormat();
  const rows = filterPlans(plans, filter);
  const chips = [
    ...(filter.status !== "all" ? [{ key: "status", label: a.cycle.step[filter.status], off: { status: "all" as const } }] : []),
    ...(filter.hazard ? [{ key: "hazard", label: w.hazard(filter.hazard), off: { hazard: null } }] : []),
    ...(filter.region ? [{ key: "region", label: filter.region, off: { region: null } }] : []),
  ];
  const review = (p: Plan) => (
    <span className={reviewDue(p, today) ? "font-semibold text-amber-800 dark:text-amber-400" : ""}>
      {p.reviewBy ? f.date(dayDate(p.reviewBy)) : a.no_review}
      {reviewDue(p, today) && <span className="block text-xs font-normal">{a.review_past}</span>}
    </span>
  );

  return (
    <section id="registre" aria-label={a.register} className="flex scroll-mt-4 flex-col gap-3 lg:col-span-12">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-fg">{a.register}</h2>
        <span className="text-xs tabular-nums text-fg-3" aria-live="polite">{tpl(a.count, { n: f.n(rows.length), total: f.n(plans.length) })}</span>
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-label={tpl(a.filter_off, { what: c.label })}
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
              aria-label={a.search_label}
              value={filter.query}
              onChange={(e) => onFilter({ ...filter, query: e.target.value })}
            />
          </div>
          {onCreate && (
            <button type="button" className="btn-primaire shrink-0 text-sm max-lg:min-h-[44px]" onClick={onCreate}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {a.new_plan}
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState carte label={plans.length > 0 ? (filter.hazard && filter.region ? a.none_covers : a.none_match) : onCreate ? tpl(a.empty_create, { action: a.new_plan }) : a.empty}>
          {plans.length > 0 && (
            <div className="mt-3">
              {filter.hazard && filter.region && <p className="mb-2 text-xs text-fg-3">{a.cycle.who.draft}</p>}
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => onFilter(NO_FILTER)}>{a.reset}</button>
            </div>
          )}
        </EmptyState>
      ) : (
        <>
          {/* Tableau à partir de `md` ; en dessous, une carte par plan. */}
          <div className="hidden md:block">
            <Table caption={a.register} headers={[m.common.ref, m.plans.col_plan, a.col_hazards, a.col_scope, a.col_actions, a.version_label, a.col_review, m.common.status]}>
              {rows.map((p) => (
                <tr key={p.id} className={TR}>
                  <td className={`${TD_MONO} whitespace-nowrap`}>{p.id}</td>
                  <td className={TD}>
                    <button type="button" className="cible-tactile text-start font-semibold text-fg hover:underline focus-visible:outline focus-visible:outline-2" onClick={() => onOpen(p.id)}><bdi>{p.name}</bdi></button>
                  </td>
                  <td className={TD_MUTED}>{w.hazards(p.hazards)}</td>
                  <td className={TD_MUTED}><bdi>{w.scope(p)}</bdi></td>
                  <td className={`${TD_MUTED} tabular-nums`}>{f.n(p.actions.length)}</td>
                  <td className={`${TD_MONO} whitespace-nowrap`}>{p.version}</td>
                  <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}>{review(p)}</td>
                  <td className={TD}><PlanPills plan={p} /></td>
                </tr>
              ))}
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((p) => (
              <li key={p.id}>
                <button type="button" className="carte flex w-full flex-col gap-2 p-3.5 text-start" onClick={() => onOpen(p.id)}>
                  <span className="flex w-full items-start justify-between gap-3">
                    <span dir="auto" className="min-w-0 break-words text-sm font-semibold leading-snug text-fg [text-align:match-parent]">{p.name}</span>
                    <span className="shrink-0"><PlanPills plan={p} /></span>
                  </span>
                  <span className="text-xs leading-snug text-fg-2">{w.hazards(p.hazards)} · <bdi>{w.scope(p)}</bdi></span>
                  <span className="flex w-full flex-wrap justify-between gap-x-3 border-t border-line pt-2 text-xs tabular-nums text-fg-2">
                    <span><span className="font-mono">{p.id}</span> · {p.version}</span>
                    <span>{tpl(a.actions_n, { n: f.n(p.actions.length) })}</span>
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

/** L'état d'un plan, et « Déclenché » s'il l'est. */
export function PlanPills({ plan, size }: { plan: Pick<Plan, "status" | "triggered">; size?: "sm" }) {
  const a = useModules().anticipation.plans;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {plan.triggered && <Pill tone="red" label={a.triggered} size={size} />}
      <Pill tone={STATUS_TONE[plan.status]} label={a.cycle.step[plan.status]} size={size} />
    </span>
  );
}
