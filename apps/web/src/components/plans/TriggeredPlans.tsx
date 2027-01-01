"use client";

// ============================================================================
// IRIS — les plans déclenchés : ce qui est fait, en retard, à venir
//
// Partagé par le registre des plans et le tableau ORSEC. Un plan par bloc :
// l'opération qu'il sert, sa progression, et les prochaines actions, que leur
// fonction coche ici même.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { incidentHref, planHref } from "@/lib/nav";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { ActionTimeline } from "@/components/plans/ActionTimeline";
import { progressOf, type Plan } from "@/lib/plans";

/** Actions montrées par plan : au-delà, la fiche du plan les a toutes. */
const SHOWN = 4;

export function TriggeredPlans({ plans, now, onOpen, className }: { plans: readonly Plan[]; now: number; /** Ouvre la fiche sur place ; absent, le nom mène au registre. */ onOpen?: (id: string) => void; className?: string }) {
  const a = useModules().anticipation.plans;
  const f = useFormat();
  const rows = plans.filter((p) => p.triggered).map((p) => ({ p, g: progressOf(p, now) }));
  const sum = (of: (r: (typeof rows)[number]) => number) => f.n(rows.reduce((s, r) => s + of(r), 0));
  const name = "min-w-0 text-start text-sm font-semibold text-fg";

  return (
    <DashPanel
      title={a.live.title}
      className={className}
      insight={tpl(a.live.insight, { n: sum((r) => r.g.done), total: sum((r) => r.g.total), late: sum((r) => r.g.late.length) })}
      empty={rows.length === 0 && a.live.none}
    >
      <ul className="flex flex-col divide-y divide-line/70">
        {rows.map(({ p, g }) => {
          const t = p.triggered!;
          const rest = g.total - g.done;
          return (
            <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                {onOpen ? (
                  <button type="button" dir="auto" className={`cible-tactile ${name} hover:underline focus-visible:outline focus-visible:outline-2`} onClick={() => onOpen(p.id)}>{p.name}</button>
                ) : (
                  <ScreenLink href={planHref(p.id)} dir="auto" className={`cible-tactile ${name} hover:underline`} text={name}>{p.name}</ScreenLink>
                )}
                <span className="text-xs tabular-nums text-fg-2">{f.when(t.since)} · <bdi>{t.byName || t.by}</bdi></span>
              </div>
              <p className="text-xs leading-snug text-fg-2">
                {t.incidentId ? (
                  <ScreenLink href={incidentHref(t.incidentId)} className="underline-offset-2 hover:underline" text="">{tpl(a.for_op, { op: t.incidentTitle ?? t.incidentId })}</ScreenLink>
                ) : t.incidentElsewhere ? a.op_elsewhere : a.preventive}
              </p>
              <div className="flex items-center gap-3">
                <ProgressBar value={g.total > 0 ? (100 * g.done) / g.total : 0} height="h-2" fill="bg-emerald-500" label={tpl(a.progress, { n: f.n(g.done), total: f.n(g.total) })} />
                <span className="shrink-0 text-xs font-semibold tabular-nums text-fg">{f.n(g.done)} / {f.n(g.total)}</span>
              </div>
              {rest > 0 ? <ActionTimeline plan={p} now={now} left={SHOWN} /> : <p className="text-xs leading-snug text-fg-2">{a.live.all_done}</p>}
              {rest > SHOWN && <p className="text-xs text-fg-3">{tpl(a.live.more, { n: f.n(rest - SHOWN) })}</p>}
            </li>
          );
        })}
      </ul>
    </DashPanel>
  );
}
