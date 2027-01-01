"use client";

import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { LEVEL_SIGNAL, useVigilance } from "@/components/anticipation/parts";
import { useScenarioWords } from "@/components/scenarios/words";
import { openLessons, toConclude, toCompute, type CoverCell, type Scenario } from "@/lib/scenarios";

/** Ce que le registre attend, du plus pressant au moins pressant : une région à jouer, un calcul, une conclusion, une leçon sans suite. */
export function TodoPanel({ scenarios, missing, onOpen, onCell, className }: { scenarios: readonly Scenario[]; missing: readonly CoverCell[]; onOpen: (id: string) => void; onCell: (c: CoverCell) => void; className: string }) {
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const v = useVigilance();
  const { n } = useFormat();

  const row = (s: Scenario, key: string, text: string, signal: Signal) => ({ key: `${s.id}-${key}`, signal, text, sub: `${s.id} · ${w.place(s)}`, open: () => onOpen(s.id) });
  const rows: { key: string; signal: Signal; text: string; sub: string; open: () => void }[] = [
    ...missing.map((c) => ({
      key: `${c.region}-${c.hazard}`,
      signal: c.level ? LEVEL_SIGNAL[c.level] : ("idle" as const),
      text: `${d.todo_missing} · ${v.low(w.hazard(c.hazard))}`,
      sub: `${c.region} · ${v.low(v.level(c.level))}`,
      open: () => onCell(c),
    })),
    ...toConclude(scenarios).map((s) => row(s, "conclude", `${d.todo_conclude} · ${s.name}`, "high")),
    ...toCompute(scenarios).map((s) => row(s, "compute", `${d.todo_compute} · ${s.name}`, "warn")),
    ...openLessons(scenarios).map((s) => row(s, "link", `${d.todo_link} · ${s.name}`, "info")),
  ];

  return (
    <div className={`${className} lg:relative lg:min-h-[22rem]`}>
      {/* Sur un poste, la liste prend la hauteur de la grille voisine et défile dedans. */}
      <Panel title={d.todo} flush className="lg:absolute lg:inset-0" actions={rows.length > 0 ? <span className="text-xs tabular-nums text-fg-3">{n(rows.length)}</span> : undefined}>
        {rows.length === 0 ? (
          <p className="p-4 text-[13px] leading-snug text-fg-2">{d.todo_none}</p>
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
