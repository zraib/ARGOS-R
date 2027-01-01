"use client";

// ============================================================================
// IRIS — schéma de ce qu'un plan fait faire, dans l'ordre des délais
//
// Un rail vertical : chaque action à son délai, avec la fonction qui s'en
// charge. Plan déclenché, le rail devient la liste de ce qui est fait, en
// retard ou attendu ; qui peut cocher une action le fait ici.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { inOrder, isLate, type Plan, type PlanAction } from "@/lib/plans";
import { failureText } from "@/components/plans/failure";
import { usePlanWords } from "@/components/plans/words";

const DOT = {
  done: "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-black",
  late: "border-danger-500 bg-danger-500/15 text-red-700 dark:text-danger-400",
  due: "border-line-strong bg-surface text-transparent",
} as const;

/** `left` : seulement les prochaines actions à faire, jusqu'à ce nombre. */
export function ActionTimeline({ plan, now, left }: { plan: Pick<Plan, "id" | "actions">; now: number; left?: number }) {
  const a = useModules().anticipation.plans;
  const setDone = useArgos((s) => s.setPlanActionDone);
  const w = usePlanWords();
  const f = useFormat();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (x: PlanAction) => {
    if (busy) return;
    setBusy(x.id);
    setError(null);
    const r = await setDone(plan.id, x.id, !x.done);
    setBusy(null);
    if (!r.ok) setError(failureText(r, a));
  };

  const list = left ? inOrder(plan.actions).filter((x) => !x.done).slice(0, left) : inOrder(plan.actions);
  if (plan.actions.length === 0) return <p className="text-[13px] text-fg-3">{a.no_actions}</p>;
  return (
    <div className="flex flex-col gap-2">
      {error && <p role="alert" className="text-[13px] font-medium text-red-700 dark:text-danger-400">{error}</p>}
      <ol className="relative flex flex-col">
        <span aria-hidden className="absolute inset-y-4 start-[13px] w-px bg-line" />
        {list.map((x) => {
          const state = x.done ? "done" : isLate(x, now) ? "late" : "due";
          const dot = `relative z-[1] flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full border ${DOT[state]}`;
          const mark = <Icon path={state === "late" ? UI_ICONS.alert : UI_ICONS.check} size={13} strokeWidth={2.6} />;
          const said = x.done
            ? tpl(a.done_by, { t: f.when(x.done.at), name: x.done.byName || x.done.by })
            : x.dueAt && (state === "late" || x.delay > 0)
              ? tpl(state === "late" ? a.overdue : a.due, { t: f.when(x.dueAt) })
              : w.delay(x.delay);
          return (
            <li key={x.id} className="flex items-start gap-3 py-1.5">
              {x.mayDo ? (
                <button
                  type="button"
                  aria-pressed={x.done !== null}
                  aria-label={tpl(x.done ? a.untick : a.tick, { action: x.text })}
                  disabled={busy !== null}
                  onClick={() => void toggle(x)}
                  className={`${dot} before:absolute before:-inset-2 before:content-[''] ${state === "due" ? "hover:border-sec hover:text-fg-3" : ""} focus-visible:outline focus-visible:outline-2`}
                >
                  {mark}
                </button>
              ) : (
                <span aria-hidden className={dot}>{mark}</span>
              )}
              <div className="min-w-0 flex-1">
                <p dir="auto" className={`text-sm leading-snug [text-align:match-parent] ${x.done ? "text-fg-2" : "font-medium text-fg"}`}>{x.text}</p>
                <p className="mt-0.5 text-xs leading-snug text-fg-2">{w.role(x.owner)}</p>
                <p className={`text-xs leading-snug tabular-nums ${state === "late" ? "font-medium text-red-700 dark:text-danger-400" : "text-fg-3"}`}>{said}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
