"use client";

import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { StackBars } from "@/components/charts/StackBars";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { TOLL_KEYS, type TollKey } from "@/lib/casualties";
import { incidentHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { tollRows } from "@/lib/orsec";

/** Une teinte par nature, la même sur la légende et les barres ; seuls les décès portent l'encre la plus forte. */
const FILL: Record<TollKey, string> = { dead: "bg-fg", contaminated: "bg-orange-500", infected: "bg-blue-500", injured: "bg-amber-500", missing: "bg-fg-3/60" };

/** Ce que la crise a coûté, opération par opération. */
export function TollPanel({ className }: { className?: string }) {
  const m = useModules();
  const c = m.anticipation.orsec.toll;
  const { n, pct } = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const incidents = useArgos((s) => s.incidents);
  const { rows, total } = tollRows(incidents);
  const top = rows[0];
  const parts = TOLL_KEYS.filter((k) => total[k] > 0).map((k) => ({ key: k, label: m.wizard[k], fill: FILL[k] }));
  return (
    <DashPanel
      title={c.title}
      className={className}
      insight={top && tpl(c.insight, { total: n(total.total), pct: pct(Math.round((100 * top.toll.total) / total.total)), op: top.title })}
      empty={rows.length === 0 && c.none}
      table={{ headers: [c.op, ...parts.map((p) => p.label), m.operations.toll.total], rows: rows.map((r) => ({ key: r.id, cells: [r.title, ...parts.map((p) => n(r.toll[p.key])), n(r.toll.total)] })) }}
    >
      <StackBars
        label={c.title}
        parts={parts}
        rows={rows.map((r) => ({ key: r.id, label: r.title, values: { ...r.toll } }))}
        onOpen={top && opens(incidentHref(top.id)) ? (id) => router.push(incidentHref(id)) : undefined}
      />
    </DashPanel>
  );
}
