"use client";

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { StackBars } from "@/components/charts/StackBars";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { usePlanWords } from "@/components/plans/words";
import { loadByOwner, type Plan } from "@/lib/plans";

/** Fonction par fonction, ce que les plans déclenchés lui demandent : fait, en retard, à venir. */
export function LoadPanel({ plans, now }: { plans: readonly Plan[]; now: number }) {
  const d = useModules().anticipation.plans.load;
  const w = usePlanWords();
  const { n } = useFormat();
  const rows = loadByOwner(plans, now);
  const top = rows[0];
  return (
    <DashPanel
      title={d.title}
      className={SPAN.small}
      insight={top?.late ? tpl(d.insight, { role: w.role(top.owner), n: n(top.late) }) : d.on_time}
      table={{ headers: [d.owner, d.done, d.late, d.left], rows: rows.map((r) => ({ key: r.owner, cells: [w.role(r.owner), n(r.done), n(r.late), n(r.left)] })) }}
    >
      <StackBars
        label={d.title}
        parts={[{ key: "done", label: d.done, fill: "bg-emerald-500" }, { key: "late", label: d.late, fill: "bg-danger-500" }, { key: "left", label: d.left, fill: "bg-sec/40" }]}
        rows={rows.map((r) => ({ key: r.owner, label: w.role(r.owner), values: { done: r.done, late: r.late, left: r.left } }))}
      />
    </DashPanel>
  );
}
