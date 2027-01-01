"use client";

import { useMemo } from "react";
import { useBriefingName } from "@/components/briefing/useBriefingName";
import { mosaicOrder } from "@/components/incidents/incidentView";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { filterActiveIncidents } from "@/lib/derive";
import { sevBadge, typeIcon } from "@/lib/helpers";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { useReading } from "@/lib/useReading";

/** Sans opération choisie : toutes celles en cours, et le dernier briefing signé de chacune. */
export function BriefingIndex() {
  const t = useDict();
  const v = useModules().briefing.view;
  const f = useFormat();
  const nameOf = useBriefingName();
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const follow = useArgos((s) => s.follow);
  const { data } = useReading("latest", () => api.getLatestBriefings(), useArgos((s) => s.briefTurn));
  const open = useMemo(() => filterActiveIncidents(incidents).sort(mosaicOrder), [incidents]);
  if (open.length === 0) return <EmptyState carte label={v.none_open} />;
  return (
    <section className="carte overflow-hidden">
      <p className="border-b border-line px-4 py-3 text-sm text-fg-2 sm:px-5">{v.pick}</p>
      <ul className="divide-y divide-line">
        {open.map((i) => {
          const last = data?.latest.find((x) => x.incidentId === i.id);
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
                <span className={`w-52 shrink-0 text-xs ${last ? "text-fg" : "text-fg-3"}`}>
                  {last ? `${nameOf(last)} · ${f.when(last.at)}` : data ? v.last_none : ""}
                  {last && <bdi className="block truncate text-fg-2">{last.byName}</bdi>}
                </span>
                <Icon path={UI_ICONS.chevronRight} size={16} className="shrink-0 text-fg-3 rtl:rotate-180 max-sm:hidden" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
