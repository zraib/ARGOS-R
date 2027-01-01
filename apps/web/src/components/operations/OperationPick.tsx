"use client";

import { useMemo, type ReactNode } from "react";
import { mosaicOrder } from "@/components/incidents/incidentView";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { filterActiveIncidents } from "@/lib/derive";
import { sevBadge, typeIcon } from "@/lib/helpers";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Un écran qui parle d'une seule opération, quand aucune n'est suivie : celles en cours, et ce que l'écran sait de chacune. */
export function OperationPick({ hint, side }: { hint: string; side: (i: Incident) => ReactNode }) {
  const t = useDict();
  const v = useModules().briefing.view;
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const follow = useArgos((s) => s.follow);
  const open = useMemo(() => filterActiveIncidents(incidents).sort(mosaicOrder), [incidents]);
  if (open.length === 0) return <EmptyState carte label={v.none_open} />;
  return (
    <section className="carte overflow-hidden">
      <p className="border-b border-line px-4 py-3 text-sm text-fg-2 sm:px-5">{hint}</p>
      <ul className="divide-y divide-line">
        {open.map((i) => {
          const sev = sevBadge(i.sev, t);
          return (
            <li key={i.id}>
              <button type="button" onClick={() => follow(i.id)} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-start transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2 max-sm:flex-wrap sm:px-5">
                <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${i.sev === "high" ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}>
                  <Icon path={typeIcon(i.type, incidentTypes)} size={18} />
                </span>
                <span className="min-w-0 flex-1 max-sm:basis-[calc(100%-4rem)]">
                  <span dir="auto" className="block break-words text-sm font-semibold text-fg [text-align:match-parent]">{i.titre}</span>
                  <span className="mt-0.5 block text-xs text-fg-2"><span className="font-mono text-fg-3">{i.id}</span> · <bdi>{i.region}</bdi></span>
                </span>
                <Badge type={sev.type} label={sev.label} />
                <span className="w-52 shrink-0 text-xs text-fg-3">{side(i)}</span>
                <Icon path={UI_ICONS.chevronRight} size={16} className="shrink-0 text-fg-3 rtl:rotate-180 max-sm:hidden" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
