"use client";

// ============================================================================
// IRIS — parcours d'identification : admis, comparaison, identifié, restitué
//
// Un schéma d'étapes : la barre dit combien de corps ont ATTEINT l'étape, la
// ligne du bas combien y ATTENDENT. L'étape où l'on attend le plus est celle
// qui bloque. Un clic ouvre le registre sur les corps de l'étape.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { FunnelStep } from "@/lib/dashboards/morgues";
import type { DviStatus } from "@/lib/types";

export function IdentificationSteps({ steps, onSelect }: { steps: readonly FunnelStep[]; onSelect: (status: DviStatus) => void }) {
  const f = useModules().tableaux.mo.funnel;
  const { n, pct } = useFormat();
  // Le restitué ne « bloque » pas : c'est la sortie du parcours.
  const stuck = [...steps].filter((s) => s.status !== "released" && s.status !== "identified").sort((a, b) => b.waiting - a.waiting)[0];
  return (
    <ol className="grid gap-x-7 gap-y-3 sm:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.status} className="relative min-w-0">
          {i > 0 && <Icon path={UI_ICONS.chevronRight} size={16} className="absolute -start-[22px] top-1/2 -translate-y-1/2 text-fg-3 max-sm:hidden rtl:rotate-180" />}
          <button
            type="button"
            onClick={() => onSelect(s.status)}
            title={f.show}
            className="flex h-full w-full flex-col gap-2 rounded-lg border border-line bg-surface p-3 text-start transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 motion-reduce:transition-none"
          >
            <span className="text-xs leading-snug text-fg-2">{f.steps[s.status]}</span>
            <span className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold leading-none tabular-nums text-fg">{n(s.reached)}</span>
              <span className="text-xs tabular-nums text-fg-3">{pct(s.pct)}</span>
            </span>
            <span className="h-2 overflow-hidden rounded-sm bg-surface-3" aria-hidden>
              <span className="block h-full rounded-sm bg-sec" style={{ width: `${s.pct}%` }} />
            </span>
            {s.status !== "released" && (
              <span className={`text-[11px] tabular-nums ${stuck?.status === s.status && s.waiting > 0 ? "font-semibold text-amber-800 dark:text-amber-400" : "text-fg-3"}`}>{tpl(f.waiting, { n: n(s.waiting) })}</span>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}
