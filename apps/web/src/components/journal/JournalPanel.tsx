"use client";

// ============================================================================
// IRIS — le journal d'une opération : la main courante et le fil automatique
// dans une seule histoire, à l'heure des faits (ADR 0090)
// ============================================================================

import { useMemo, useState } from "react";
import { JournalLines } from "@/components/journal/JournalLines";
import { JournalSheet } from "@/components/journal/JournalSheet";
import { useLogbook } from "@/components/journal/useLogbook";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { JOURNAL_FILTERS, journalOf, type JournalFilter } from "@/lib/logbook";
import { useArgos, useModules } from "@/lib/store";
import type { FeedItem, Incident } from "@/lib/types";

/** Lignes montrées d'abord : une opération d'une semaine en compte des centaines. */
const PAGE = 60;
const NONE: never[] = [];

export function JournalPanel({ incident, feed }: { incident: Incident; feed: readonly FeedItem[] }) {
  const l = useModules().journal.log;
  const f = useFormat();
  const open = useArgos((s) => s.openCommand);
  const { data, status, reads, retry } = useLogbook(incident.id);
  const entries = data?.entries ?? NONE;
  const [asked, setFilter] = useState<JournalFilter>("all");
  const filter = reads ? asked : "auto";
  const [shown, setShown] = useState(PAGE);
  const [printing, setPrinting] = useState(false);
  const lines = useMemo(() => journalOf(entries, feed, filter), [entries, feed, filter]);
  const bothSides = new Set(entries.map((e) => e.side)).size > 1;
  const count = { all: entries.length + feed.length, log: entries.length, auto: feed.length };
  const unread = reads && !data;

  return (
    <section aria-label={l.title} className="carte min-w-0 overflow-clip">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-sm font-semibold text-fg">{l.title}</h2>
          <p className="text-xs leading-snug text-fg-3">{incident.st === "closed" && reads ? l.closed : l.hint}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {reads && (
            <Segmented
              label={l.filter}
              value={filter}
              onChange={(v) => {
                setFilter(v);
                setShown(PAGE);
              }}
              options={JOURNAL_FILTERS.map((v) => ({ value: v, label: l.filters[v], count: count[v] }))}
            />
          )}
          {lines.length > 0 && (
            <button type="button" className="btn-secondaire cible-tactile text-sm" onClick={() => setPrinting(true)}>
              <Icon path={UI_ICONS.file} size={14} />
              {l.print}
            </button>
          )}
          {data?.writes && (
            <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => open({ kind: "log", incidentId: incident.id })}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {l.write}
            </button>
          )}
        </div>
      </header>
      {unread && status !== "loading" && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 text-sm text-fg-2">
          {l.failed}
          <button type="button" className="btn-secondaire cible-tactile text-[13px]" onClick={retry}>{l.retry}</button>
        </div>
      )}
      {unread && status === "loading" ? (
        <p role="status" className="px-4 py-10 text-center text-sm text-fg-3">{l.loading}</p>
      ) : lines.length === 0 ? (
        <div className="p-4"><EmptyState label={l.empty[filter]} /></div>
      ) : (
        <>
          <JournalLines lines={lines.slice(0, shown)} bothSides={bothSides} />
          {lines.length > shown && (
            <button type="button" className="btn-discret cible-tactile m-2 text-[13px]" onClick={() => setShown(lines.length)}>
              {tpl(l.more, { n: f.n(lines.length - shown) })}
            </button>
          )}
        </>
      )}
      {printing && <JournalSheet incident={incident} lines={lines} onDone={() => setPrinting(false)} />}
    </section>
  );
}
