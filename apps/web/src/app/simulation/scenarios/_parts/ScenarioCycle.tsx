"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { StepChain, type ChainStep } from "@/components/charts/StepChain";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useScenarioWords } from "@/components/scenarios/words";
import { openLessons, summarise, toConclude, toCompute, type Scenario, type ScenarioStatus, type ScenariosFilter } from "@/lib/scenarios";

const ICON: Record<ScenarioStatus, string> = { draft: UI_ICONS.edit, computed: NAV_ICONS.map, used: UI_ICONS.check, archived: UI_ICONS.archive };

/** Du brouillon à la leçon : combien de scénarios à chaque étape, et ce que chacune attend. Une case filtre le registre. */
export function ScenarioCycle({ scenarios, status, onPick }: { scenarios: readonly Scenario[]; status: ScenariosFilter["status"]; onPick: (s: ScenariosFilter["status"]) => void }) {
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const { n } = useFormat();
  const sum = summarise(scenarios);
  const compute = toCompute(scenarios).length;
  const conclude = toConclude(scenarios).length;
  const open = openLessons(scenarios).length;

  const step = (key: ScenarioStatus, signal: ChainStep["signal"], sub?: string): ChainStep => ({
    key,
    icon: ICON[key],
    title: w.status(key),
    signal,
    value: n(sum[key]),
    sub,
    who: d.who[key],
    act: d.cycle_all,
    pressed: status === key,
    onOpen: () => onPick(status === key ? "all" : key),
    apart: key === "archived",
  });

  return (
    <DashPanel
      title={d.cycle}
      className={SPAN.full}
      insight={sum.total === 0 ? d.cycle_insight_none : tpl(d.cycle_insight, { compute: n(compute), conclude: n(conclude), open: n(open) })}
    >
      <StepChain
        label={d.cycle}
        steps={[
          step("draft", compute > 0 ? "warn" : "idle", compute > 0 ? tpl(d.todo_compute_n, { n: n(compute) }) : d.status_what.draft),
          step("computed", conclude > 0 ? "high" : "idle", conclude > 0 ? tpl(d.todo_conclude_n, { n: n(conclude) }) : d.status_what.computed),
          step("used", sum.used > 0 ? "ok" : "idle", open > 0 ? tpl(d.todo_link_n, { n: n(open) }) : d.status_what.used),
          step("archived", "idle", d.status_what.archived),
        ]}
      />
    </DashPanel>
  );
}
