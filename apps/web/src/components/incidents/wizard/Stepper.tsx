"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useModules } from "@/lib/store";

/**
 * Fil des étapes d'un assistant (déclaration d'incident, sous-incident).
 *
 * Une étape franchie porte une coche, l'étape en cours l'aplat d'accent : on
 * lit où l'on en est sans compter. Sous `sm` les libellés ne tiennent pas côte
 * à côte (390 px ÷ 4) : seules les pastilles restent, et l'étape en cours est
 * rappelée en clair sur la ligne du dessous.
 */
export function Stepper({ steps, step }: { steps: string[]; step: number }) {
  const wz = useModules().operations.wizard;
  return (
    <div>
      <ol aria-label={wz.steps_label} className="flex items-center gap-2">
        {steps.map((label, i) => {
          const num = i + 1;
          const done = step > num;
          const current = step === num;
          const last = i === steps.length - 1;
          return (
            <li key={label} aria-current={current ? "step" : undefined} className={`flex min-w-0 items-center gap-2 ${last ? "" : "flex-1"}`}>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors ${
                  current ? "bg-accent-fill text-accent-on" : done ? "bg-accent-fill/20 text-accent" : "bg-surface-3 text-fg-2"
                }`}
              >
                {done ? <Icon path={UI_ICONS.check} size={13} strokeWidth={3} /> : <span aria-hidden>{num}</span>}
                <span className="sr-only">{tpl(wz.step_of, { n: num, total: steps.length })}</span>
              </span>
              <span className={`hidden truncate text-xs sm:inline ${current ? "font-semibold text-fg" : "text-fg-2"}`}>{label}</span>
              <span className="sr-only sm:hidden">{label}</span>
              {!last && <span aria-hidden className={`h-px min-w-[12px] flex-1 ${done ? "bg-accent/60" : "bg-line-strong"}`} />}
            </li>
          );
        })}
      </ol>
      <p aria-hidden className="mt-2 text-sm font-semibold text-fg sm:hidden">
        <span className="font-normal text-fg-2">{tpl(wz.step_of, { n: step, total: steps.length })}</span>
        <span className="mx-1.5 text-fg-3">·</span>
        {steps[step - 1]}
      </p>
    </div>
  );
}
