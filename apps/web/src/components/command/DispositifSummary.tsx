"use client";

import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { farActive, farState, tacticalPosts } from "@/lib/command";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { STATE_TONE } from "@/components/command/DispositifPanel";

/** Le dispositif en deux lignes, dans la fiche rapide : qui conduit, qui tient le terrain. Les gestes sont sur la fiche entière. */
export function DispositifSummary({ incident }: { incident: Incident }) {
  const p = useModules().dispositif.panel;
  const state = farState(incident);
  const chief = incident.command?.far?.seats.find((s) => s.role === "far_chef")?.name;
  const rows = farActive(incident)
    ? [
        { key: "far", post: p.far, who: chief },
        ...tacticalPosts(incident).map((g) => ({ key: g.id, post: `${p.tactical} · ${g.zone || p.whole}`, who: g.seats.find((s) => s.role === "pct_chef")?.name })),
      ]
    : [];
  return (
    <section className="rounded-xl border border-line bg-surface p-3">
      <h3 className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
        <Icon path={UI_ICONS.shield} size={13} />
        {p.title}
        <Pill tone={STATE_TONE[state]} label={p.state[state]} />
      </h3>
      {rows.length > 0 && (
        <dl className="mt-2 flex flex-col gap-1.5">
          {rows.map((r) => (
            <div key={r.key} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-surface-2 px-3 py-2">
              <dt className="text-xs text-fg-2">{r.post}</dt>
              <dd dir="auto" className="text-sm font-medium text-fg">{r.who ?? p.vacant}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
