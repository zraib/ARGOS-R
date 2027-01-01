"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { StepChain, type ChainStep } from "@/components/charts/StepChain";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useVigilance } from "@/components/anticipation/parts";
import { usePlanWords } from "@/components/plans/words";
import { missingForForce, progressOf, reviewDue, summarise, type CoverCell, type Plan, type PlansFilter } from "@/lib/plans";

type Step = "draft" | "review" | "active" | "triggered" | "expired";

const ICON: Record<Step, string> = { draft: UI_ICONS.edit, review: UI_ICONS.eye, active: UI_ICONS.check, triggered: UI_ICONS.alert, expired: NAV_ICONS.plans };

/** Schéma : du brouillon au déclenchement, combien de plans à chaque étape et qui la tient. Une case filtre le registre. */
export function PlanCycle({ plans, missing, today, now, status, onPick }: { plans: readonly Plan[]; missing: readonly CoverCell[]; today: string; now: number; status: PlansFilter["status"]; onPick: (s: PlansFilter["status"]) => void }) {
  const a = useModules().anticipation.plans;
  const c = a.cycle;
  const w = usePlanWords();
  const v = useVigilance();
  const { n } = useFormat();
  const sum = summarise(plans);
  const late = plans.filter((p) => p.triggered).flatMap((p) => progressOf(p, now).late).sort((x, y) => (x.dueAt ?? "").localeCompare(y.dueAt ?? ""));
  const due = plans.filter((p) => reviewDue(p, today)).length;
  const ready = plans.filter((p) => p.status === "review" && missingForForce(p).length === 0).length;
  const empty = plans.filter((p) => p.status === "draft" && p.actions.length === 0).length;

  const said =
    late.length > 0
      ? tpl(c.late, { n: n(late.length), action: late[0].text })
      : missing[0]
        ? tpl(c.missing, { region: missing[0].region, hazard: v.low(w.hazard(missing[0].hazard)), level: v.low(v.level(missing[0].level)) })
        : due > 0
          ? tpl(c.review_due, { n: n(due) })
          : tpl(c.calm, { n: n(sum.active) });

  const step = (key: Step, signal: ChainStep["signal"], sub?: string): ChainStep => ({
    key,
    icon: ICON[key],
    title: c.step[key],
    signal,
    value: n(sum[key]),
    sub,
    who: c.who[key],
    act: c.filter,
    pressed: status === key,
    onOpen: () => onPick(status === key ? "all" : key),
    apart: key === "expired",
  });

  return (
    <DashPanel title={c.title} className={SPAN.full} insight={said}>
      <StepChain
        label={c.title}
        steps={[
          step("draft", "idle", tpl(c.draft_sub, { n: n(empty) })),
          step("review", ready > 0 ? "warn" : "idle", tpl(c.review_sub, { n: n(ready) })),
          step("active", due > 0 ? "warn" : sum.active > 0 ? "ok" : "idle", tpl(c.active_sub, { n: n(due) })),
          step("triggered", late.length > 0 ? "crit" : sum.triggered > 0 ? "info" : "idle", tpl(c.triggered_sub, { n: n(late.length) })),
          step("expired", "idle"),
        ]}
      />
    </DashPanel>
  );
}
