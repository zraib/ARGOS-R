"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { usePlanWords } from "@/components/plans/words";
import { dayDate } from "@/lib/anticipation/vigilance";
import { missingForForce, reviewDue, type CoverCell, type Plan } from "@/lib/plans";

/** Ce que le registre attend, du plus urgent au moins urgent : un plan qui manque, un plan à compléter, à valider, à revoir. */
export function TodoPanel({ plans, missing, today, onPlan, onCell, className }: { plans: readonly Plan[]; missing: readonly CoverCell[]; today: string; onPlan: (id: string) => void; onCell: (c: CoverCell) => void; className: string }) {
  const d = useModules().anticipation.plans.todo;
  const w = usePlanWords();
  const v = useVigilance();
  const { dateLong } = useFormat();

  const rows: { key: string; signal: Signal; text: string; sub: string; open: () => void }[] = [
    ...missing.map((c) => ({
      key: `${c.region}-${c.hazard}`,
      signal: c.level ? LEVEL_SIGNAL[c.level] : ("idle" as const),
      text: tpl(d.missing, { hazard: v.low(w.hazard(c.hazard)) }),
      sub: tpl(d.missing_sub, { region: c.region, level: v.low(v.level(c.level)) }),
      open: () => onCell(c),
    })),
    ...plans.flatMap((p) => {
      const row = (key: string, shape: string, signal: Signal = "warn", date = "") => ({ key: `${p.id}-${key}`, signal, text: tpl(shape, { plan: p.name, date }), sub: w.scope(p), open: () => onPlan(p.id) });
      const lacks = p.status === "review" || p.status === "active" ? missingForForce(p) : [];
      return [
        ...lacks.map((l) => row(l, l === "scope" ? d.no_scope : d.no_actions)),
        ...(p.status === "review" && lacks.length === 0 ? [row("force", d.to_force, "info")] : []),
        ...(reviewDue(p, today) ? [row("review", d.review_due, "warn", dateLong(dayDate(p.reviewBy!)))] : []),
      ];
    }),
  ];

  return (
    <div className={`${className} lg:relative lg:min-h-[22rem]`}>
      {/* Sur un poste, la liste prend la hauteur de la grille voisine et défile dedans. */}
      <Panel title={d.title} flush className="lg:absolute lg:inset-0">
        {rows.length === 0 ? (
          <p className="p-4 text-[13px] leading-snug text-fg-2">{d.none}</p>
        ) : (
          <ul className="max-h-[28rem] divide-y divide-line/70 overflow-y-auto lg:h-full lg:max-h-none">
            {rows.map((r) => (
              <li key={r.key}>
                <button type="button" onClick={r.open} className="flex min-h-[44px] w-full items-start gap-2.5 px-4 py-2.5 text-start hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2">
                  <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full bg-current ${SIGNAL_TEXT[r.signal]}`} />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block text-[13px] leading-snug text-fg [text-align:match-parent]">{r.text}</span>
                    <span dir="auto" className="block text-xs leading-snug text-fg-3 [text-align:match-parent]">{r.sub}</span>
                  </span>
                  <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="mt-1 shrink-0 text-fg-3 rtl:rotate-180" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
