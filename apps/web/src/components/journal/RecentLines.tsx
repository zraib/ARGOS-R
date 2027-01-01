"use client";

import { useMemo } from "react";
import { useLogbook } from "@/components/journal/useLogbook";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventTime } from "@/components/ui/EventTime";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { feedDot } from "@/lib/feed";
import { UI_ICONS } from "@/lib/icons";
import { journalOf } from "@/lib/logbook";
import { useArgos, useModules } from "@/lib/store";
import type { FeedItem, Incident } from "@/lib/types";

const SHOWN = 6;
const NONE: never[] = [];

/** Les dernières lignes du journal, et de quoi en inscrire une sans changer de partie. Une ligne rayée n'apprend plus rien ici. */
export function RecentLines({ incident, feed, onAll }: { incident: Incident; feed: readonly FeedItem[]; onAll: () => void }) {
  const j = useModules().journal;
  const open = useArgos((s) => s.openCommand);
  const { data } = useLogbook(incident.id);
  const entries = data?.entries ?? NONE;
  const lines = useMemo(() => journalOf(entries.filter((e) => !e.struck), feed).slice(0, SHOWN), [entries, feed]);
  return (
    <Panel
      title={j.recent}
      actions={
        <>
          {lines.length > 0 && <button type="button" className="btn-discret cible-tactile text-xs" onClick={onAll}>{j.recent_all}</button>}
          {data?.writes && (
            <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => open({ kind: "log", incidentId: incident.id })}>
              <Icon path={UI_ICONS.plus} size={14} strokeWidth={2.4} />
              {j.log.write}
            </button>
          )}
        </>
      }
    >
      {lines.length === 0 ? (
        <EmptyState label={j.recent_none} />
      ) : (
        <ol className="flex flex-col">
          {lines.map((l, k) => (
            <li key={l.key} className="relative flex items-start gap-3 pb-3 last:pb-0">
              {k < lines.length - 1 && <span aria-hidden className="absolute bottom-0 start-[3px] top-3 w-px bg-line" />}
              <span aria-hidden className={`relative mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full ${l.kind === "log" ? "bg-sec" : feedDot(l.item.c)}`} />
              <EventTime stack at={l.at} time={l.kind === "auto" ? l.item.time : undefined} className="w-12 shrink-0 pt-px font-mono text-xs text-fg-3" />
              {l.kind === "log" ? (
                <span dir="auto" className="min-w-0 flex-1 break-words text-sm leading-snug text-fg [text-align:match-parent]">
                  {l.entry.event}
                  {l.entry.event && l.entry.action && " "}
                  {l.entry.action && <span className="text-fg-2">{l.entry.action}</span>}
                </span>
              ) : (
                <span dir="auto" className="min-w-0 flex-1 break-words text-[13px] leading-snug text-fg-2 [text-align:match-parent]">{l.item.txt}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
