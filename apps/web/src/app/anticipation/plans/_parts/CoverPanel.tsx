"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { HAZARD_ICONS, UI_ICONS } from "@/lib/icons";
import { HeatMatrix, type HeatCell } from "@/components/charts/HeatMatrix";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { useVigilance } from "@/components/anticipation/parts";
import { usePlanWords } from "@/components/plans/words";
import { PLAN_HAZARDS, type CoverCell, type PlanHazard } from "@/lib/plans";
import { ACT_LEVEL } from "@/lib/anticipation/vigilance";

const iconOf = (h: PlanHazard) => (h === "nrbc" ? UI_ICONS.alert : h === "epidemic" ? UI_ICONS.users : HAZARD_ICONS[h]);
const SIGNAL = { triggered: "info", active: "ok", missing: "crit", coming: "idle", none: "idle" } as const;

/** La couverture du pays : région par région, aléa par aléa. Une case ouvre les plans qu'elle compte, ou le plan qui manque. */
export function CoverPanel({ cover, watched, onPick }: { cover: readonly (readonly CoverCell[])[]; /** La vigilance est lue : les manques se voient. */ watched: boolean; onPick: (c: CoverCell) => void }) {
  const d = useModules().anticipation.plans.cover;
  const w = usePlanWords();
  const v = useVigilance();
  const { n } = useFormat();
  const cells = cover.flat();
  const missing = cells.filter((c) => c.state === "missing").sort((a, b) => (b.level ?? 0) - (a.level ?? 0));
  const threatened = cells.some((c) => (c.level ?? 0) >= ACT_LEVEL);

  const cellOf = (c: CoverCell): HeatCell => {
    const count = c.state === "coming" ? c.coming.length : c.force.length;
    return {
      text: c.state === "missing" || c.state === "coming" ? d.text[c.state] : c.state === "none" ? "–" : n(count),
      sub: c.state === "triggered" ? d.text.triggered : c.state === "missing" ? v.low(v.level(c.level)) : undefined,
      signal: SIGNAL[c.state],
      title: tpl(d.cell[c.state], { region: c.region, hazard: v.low(w.hazard(c.hazard)), n: n(count), level: v.low(v.level(c.level)) }),
      onOpen: c.state === "none" ? undefined : () => onPick(c),
    };
  };

  return (
    <DashPanel
      title={d.title}
      className={SPAN.wide}
      insight={
        !watched
          ? d.unread
          : missing[0]
            ? tpl(d.missing, { n: n(missing.length), hazard: v.low(w.hazard(missing[0].hazard)), region: missing[0].region })
            : threatened ? d.met : d.calm
      }
    >
      <div className="flex flex-col gap-2">
        <HeatMatrix
          caption={d.title}
          corner={d.region}
          columns={PLAN_HAZARDS.map((h) => ({
            key: h,
            title: w.hazard(h),
            label: (
              <span className="inline-flex flex-col items-center gap-1">
                <Icon path={iconOf(h)} size={15} className="text-sec" />
                {w.hazard(h)}
              </span>
            ),
          }))}
          rows={cover.map((row) => ({ key: row[0].region, label: row[0].region, cells: row.map(cellOf) }))}
        />
        <p className="text-[11px] leading-snug text-fg-3">{d.note}</p>
      </div>
    </DashPanel>
  );
}
