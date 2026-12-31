"use client";

// ============================================================================
// IRIS — la colonne des canaux
//
// Tout ce que ce compte lit, rangé comme le dispositif : les invitations qui
// attendent une réponse, les opérations (chacune avec ses canaux), les réseaux
// permanents, les canaux privés, les conversations directes. La recherche
// répond sur les noms aussitôt, et sur les messages par le serveur.
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import { FilterChips } from "@/components/console";
import { ChannelGlyph, UnreadBadge } from "@/components/comms/marks";
import { useIsMe, useLastLine, useOnline, useUnreadLabel } from "@/components/comms/useComms";
import { InvitationCard } from "@/components/comms/InvitationCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventTime } from "@/components/ui/EventTime";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { CHANNEL_FILTERS, channelFullName, channelName, groupChannels, matching, passes, type ChannelFilter, type OperationGroup } from "@/lib/comms/channels";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Channel, MessageHit } from "@/lib/types";

/** Combien d'opérations restent dépliées d'office : au-delà, la liste ne se parcourt plus. */
const OPEN_OPERATIONS = 2;
const SEARCH_DELAY_MS = 300;

export function ChannelList({
  current, onPlan, filter, onFilter, onPick, onOpenPlan, onNew,
}: {
  current: string | null;
  /** Le plan des transmissions est affiché. */
  onPlan: boolean;
  filter: ChannelFilter;
  onFilter: (f: ChannelFilter) => void;
  onPick: (id: string) => void;
  onOpenPlan: () => void;
  onNew: () => void;
}) {
  const m = useModules();
  const l = m.comms.list;
  const { n } = useFormat();
  const channels = useArgos((s) => s.comChannels);
  const invitations = useArgos((s) => s.comInvitations);
  const [q, setQ] = useState("");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const query = q.trim();
  const search = useMessageSearch(query);

  const shown = useMemo(() => matching(channels.filter((c) => passes(c, filter)), query, m), [channels, filter, query, m]);
  const groups = useMemo(() => groupChannels(shown), [shown]);
  const options = CHANNEL_FILTERS.map((value) => ({ value, label: l.filters[value], count: channels.filter((c) => passes(c, value)).length }))
    .filter((o) => o.value === "all" || o.value === filter || o.count > 0);
  const isOpen = (g: OperationGroup, i: number) => toggled[g.incidentId] ?? (!!query || filter === "unread" || g.unread > 0 || (!g.closed && i < OPEN_OPERATIONS) || g.channels.some((c) => c.id === current));

  const row = (c: Channel) => <Row key={c.id} channel={c} on={c.id === current} onPick={onPick} />;
  const section = (title: string, list: Channel[]) =>
    list.length > 0 && (
      <section key={title} aria-label={title}>
        <h3 className="surtitre px-4 pb-1.5 pt-4">{title}</h3>
        <ul>{list.map(row)}</ul>
      </section>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-line px-4 pb-3 pt-3.5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Icon path={UI_ICONS.search} size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              type="search"
              className="input-champ cible-tactile w-full ps-8 text-base md:text-sm"
              placeholder={l.search_short}
              aria-label={l.search_ph}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && q) {
                  e.stopPropagation();
                  setQ("");
                }
              }}
            />
          </div>
          <button type="button" className="btn-primaire cible-tactile shrink-0 text-sm" onClick={onNew}>
            <Icon path={UI_ICONS.plus} size={14} />
            {l.new}
          </button>
        </div>
        <FilterChips options={options} value={filter} onChange={onFilter} label={l.filter} format={n} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-24 lg:pb-4">
        <button
          type="button"
          aria-current={onPlan || undefined}
          onClick={onOpenPlan}
          className={`relative flex w-full items-center gap-3 border-b border-line px-4 py-3 text-start transition-colors hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${onPlan ? "bg-sec/[0.07]" : ""}`}
        >
          {onPlan && <span aria-hidden className="absolute inset-y-0 start-0 w-0.5 bg-sec" />}
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sec/40 bg-sec/10 text-sec">
            <Icon path={NAV_ICONS.analytics} size={16} />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{l.plan}</span>
          <Icon path={UI_ICONS.chevronRight} size={14} className="shrink-0 text-fg-3 rtl:-scale-x-100" />
        </button>

        {invitations.length > 0 && !query && (
          <section aria-label={l.invitations} className="border-b border-line px-4 pb-3">
            <h3 className="surtitre pb-1.5 pt-4">{l.invitations}</h3>
            <div className="flex flex-col gap-2">
              {invitations.map((i) => (
                <InvitationCard key={i.channelId} invitation={i} onJoined={onPick} />
              ))}
            </div>
          </section>
        )}

        {groups.operations.length > 0 && (
          <section aria-label={l.operations}>
            <h3 className="surtitre px-4 pb-1.5 pt-4">{l.operations}</h3>
            {groups.operations.map((g, i) => (
              <Operation key={g.incidentId} group={g} open={isOpen(g, i)} onToggle={(open) => setToggled((x) => ({ ...x, [g.incidentId]: open }))}>
                {g.channels.map(row)}
              </Operation>
            ))}
          </section>
        )}
        {section(l.networks, groups.networks)}
        {section(l.private, groups.privates)}
        {section(l.direct, groups.directs)}
        {section(l.observed, groups.observed)}

        {query.length >= 2 && <Found query={query} search={search} onPick={onPick} />}
        {shown.length === 0 && (query.length < 2 || search.hits?.length === 0) && (
          <div className="p-4">
            <EmptyState label={query ? tpl(l.no_match, { q: query }) : l.nothing} />
          </div>
        )}
      </div>
    </div>
  );
}

function Operation({ group: g, open, onToggle, children }: { group: OperationGroup; open: boolean; onToggle: (open: boolean) => void; children: React.ReactNode }) {
  const l = useModules().comms.list;
  const unreadLabel = useUnreadLabel();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggle(!open)}
        className="flex w-full items-center gap-2 px-4 py-2 text-start transition-colors hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))] max-lg:min-h-[44px]"
      >
        <Icon path={UI_ICONS.chevronRight} size={13} className={`shrink-0 text-fg-3 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-90" : "rtl:-scale-x-100"}`} />
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-[13px] font-semibold text-fg [text-align:match-parent]">{g.title ?? g.incidentId}</span>
          {g.title && <span dir="ltr" className="block font-mono text-[11px] text-fg-3 [text-align:match-parent]">{g.incidentId}</span>}
        </span>
        {g.closed && <Pill tone="gray" size="sm" label={l.closed} />}
        {!open && <UnreadBadge n={g.unread} label={unreadLabel(g.unread)} />}
      </button>
      {open && <ul>{children}</ul>}
    </div>
  );
}

function Row({ channel: c, on, onPick }: { channel: Channel; on: boolean; onPick: (id: string) => void }) {
  const m = useModules();
  const t = useDict();
  const { n } = useFormat();
  const lastLine = useLastLine();
  const unreadLabel = useUnreadLabel();
  const online = useOnline();
  const inCall = useArgos((s) => s.voiceRooms[c.id]?.length ?? 0);
  const typing = useArgos((s) => s.rtTyping[c.id]);
  const line = lastLine(c);
  return (
    <li>
      <button
        type="button"
        aria-current={on || undefined}
        onClick={() => onPick(c.id)}
        className={`relative flex w-full items-center gap-3 px-4 py-2 text-start transition-colors hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${on ? "bg-sec/[0.07]" : ""}`}
      >
        {on && <span aria-hidden className="absolute inset-y-0 start-0 w-0.5 bg-sec" />}
        <span className="relative">
          <ChannelGlyph channel={c} />
          {c.kind === "direct" && c.basis === "member" && <Online on={online(c.person?.matricule)} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span dir="auto" className={`min-w-0 flex-1 truncate text-[13px] [text-align:match-parent] ${c.unread > 0 ? "font-semibold text-fg" : "font-medium text-fg"}`}>{channelName(c, m)}</span>
            {c.last && <EventTime at={c.last.at} className="shrink-0 text-[11px] text-fg-3" />}
          </span>
          <span className="flex items-center gap-2">
            <span dir="auto" className={`min-w-0 flex-1 truncate text-xs [text-align:match-parent] ${c.unread > 0 ? "text-fg-2" : "text-fg-3"}`}>
              {typing ? <span className="text-sec">{tpl(t.ch_typing, { nom: typing.nom })}</span> : c.region && !c.last ? c.region : line}
            </span>
            {inCall > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400" title={tpl(m.comms.list.in_call, { n: n(inCall) })}>
                <Icon path={UI_ICONS.voice} size={12} />
                <span aria-hidden className="tabular-nums">{n(inCall)}</span>
                <span className="sr-only">{tpl(m.comms.list.in_call, { n: n(inCall) })}</span>
              </span>
            )}
            {c.closed && !c.incidentId && <Pill tone="gray" size="sm" label={m.comms.list.channel_closed} />}
            <UnreadBadge n={c.unread} label={unreadLabel(c.unread)} />
          </span>
        </span>
      </button>
    </li>
  );
}

function Online({ on }: { on: boolean }) {
  return on ? <span aria-hidden className="absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-surface" /> : null;
}

interface MessageSearch {
  hits: MessageHit[] | null;
  failed: boolean;
}

/** Les messages qui portent ce texte, cherchés par le serveur une fois la frappe posée. */
function useMessageSearch(query: string): MessageSearch {
  const searchMessages = useArgos((s) => s.searchMessages);
  const [state, setState] = useState<MessageSearch>({ hits: null, failed: false });
  useEffect(() => {
    setState({ hits: null, failed: false });
    if (query.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const hits = await searchMessages(query);
      if (live) setState({ hits, failed: hits === null });
    }, SEARCH_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, searchMessages]);
  return state;
}

function Found({ query, search, onPick }: { query: string; search: MessageSearch; onPick: (id: string) => void }) {
  const m = useModules();
  const l = m.comms.list;
  const isMe = useIsMe();
  if (search.failed) return <p role="alert" className="px-4 py-3 text-xs text-red-700 dark:text-danger-400">{l.search_failed}</p>;
  if (!search.hits) return <p role="status" className="px-4 py-3 text-xs text-fg-3">{l.searching}</p>;
  if (search.hits.length === 0) return null;
  return (
    <section aria-label={l.messages}>
      <h3 className="surtitre px-4 pb-1.5 pt-4">{l.messages}</h3>
      <ul className="divide-y divide-line border-y border-line">
        {search.hits.map(({ channel, message }) => (
          <li key={`${channel.id}-${message.id}`}>
            <button type="button" onClick={() => onPick(channel.id)} className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-start transition-colors hover:bg-surface-3">
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-fg-3">{channelFullName(channel, m)}</span>
                <EventTime at={message.at} className="shrink-0 text-[11px] text-fg-3" />
              </span>
              <span dir="auto" className="line-clamp-2 text-xs text-fg [text-align:match-parent]">
                <span className="font-semibold">{isMe(message.author) ? m.comms.you : message.who}</span>
                {" · "}
                <Marked text={message.txt || message.attachment?.name || ""} query={query} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Le texte trouvé, avec ce qu'on cherchait en évidence. */
function Marked({ text, query }: { text: string; query: string }) {
  const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Composé, une lettre accentuée reste une lettre : les rangs du texte replié sont ceux du texte lu.
  const letters = [...text.normalize("NFC")];
  const sought = [...fold(query)];
  const at = letters.findIndex((_, i) => sought.every((x, k) => letters[i + k] !== undefined && fold(letters[i + k]) === x));
  if (at < 0) return <>{text}</>;
  const start = Math.max(0, at - 40);
  return (
    <>
      {start > 0 ? "…" : ""}
      {letters.slice(start, at).join("")}
      <mark className="rounded-sm bg-accent-fill/25 text-fg">{letters.slice(at, at + sought.length).join("")}</mark>
      {letters.slice(at + sought.length).join("")}
    </>
  );
}
