"use client";

// ============================================================================
// IRIS — sur la fiche d'une opération : les plans qui la servent
//
// Ceux qui sont déclenchés pour elle, avec ce qu'il reste à faire, et ceux qui
// sont prêts pour son aléa dans sa région. Un aléa sans plan se dit aussi : la
// conduite sait alors qu'aucun document ne la guide.
// ============================================================================

import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { useNow } from "@/components/incidents/useNow";
import { HREF, planHref } from "@/lib/nav";
import { ActionTimeline } from "@/components/plans/ActionTimeline";
import { usePlanWords } from "@/components/plans/words";
import { usePlans } from "@/components/plans/usePlans";
import { HAZARDS_OF_TYPE, plansFor, progressOf } from "@/lib/plans";
import type { Incident } from "@/lib/types";

/** Actions montrées par plan déclenché : la fiche du plan les a toutes. */
const SHOWN = 3;

export function OperationPlans({ incident: i }: { incident: Incident }) {
  const a = useModules().anticipation.plans;
  const w = usePlanWords();
  const f = useFormat();
  const now = useNow(30_000);
  const { plans, read } = usePlans();
  const canCommand = useArgos((s) => s.plansRegister?.canCommand === true);
  const expected = (HAZARDS_OF_TYPE[i.type] ?? []).length > 0;
  const list = plansFor(plans, i);
  // Un compte qui ne lit pas le registre, une opération close, un accident qu'aucun plan d'aléa ne vise : rien à dire.
  if (!read || i.st === "closed" || (list.length === 0 && !expected)) return null;

  const name = "min-w-0 text-start text-sm font-semibold text-fg";
  return (
    <Panel title={a.op.title} actions={<ScreenLink href={HREF.plans} className="btn-discret cible-tactile text-xs">{a.op.all}</ScreenLink>}>
      {list.length === 0 ? (
        <p className="text-[13px] leading-snug text-fg-2">{a.op.none}</p>
      ) : (
        <ul className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          {list.map((p) => {
            const mine = p.triggered?.incidentId === i.id;
            const g = progressOf(p, now);
            return (
              <li key={p.id} className="flex min-w-0 flex-col gap-1.5">
                <ScreenLink href={planHref(p.id, mine ? undefined : i.id)} dir="auto" className={`cible-tactile ${name} hover:underline`} text={name}>{p.name}</ScreenLink>
                <p className="text-xs leading-snug text-fg-2">
                  {mine ? tpl(a.progress, { n: f.n(g.done), total: f.n(g.total) }) : p.triggered ? a.op.elsewhere : canCommand && p.within ? a.op.ready_yours : a.op.ready}
                  {" \u00b7 "}
                  {mine && g.late.length > 0 ? <span className="font-medium text-red-700 dark:text-danger-400">{tpl(a.op.late, { n: f.n(g.late.length) })}</span> : w.scope(p)}
                </p>
                {mine && (g.done < g.total ? <ActionTimeline plan={p} now={now} left={SHOWN} /> : <p className="text-xs leading-snug text-fg-2">{a.live.all_done}</p>)}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
