"use client";

// ============================================================================
// IRIS — le plan des transmissions
//
// Ce que le centre montre quand aucun canal n'est ouvert : pour chaque
// opération, les trois PC en colonnes et, sur chaque ligne, la liaison qui
// joint les cellules de même niveau (réponses 14 à 19). On voit qui tient
// chaque fonction et qui est connecté, on clique, on parle. Le plan ne montre
// que les canaux où ce compte entre.
// ============================================================================

import Link from "next/link";
import { useMemo } from "react";
import { ConsoleBand, SideMark } from "@/components/console";
import { ChannelGlyph, PresenceDot, UnreadBadge, channelIcon } from "@/components/comms/marks";
import { useIsMe, useLastLine, useOnline, useUnreadLabel } from "@/components/comms/useComms";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventTime } from "@/components/ui/EventTime";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { POSTS, channelName, groupChannels, passes, planOf, totalUnread, type ChannelFilter, type LiaisonRow, type OperationGroup, type PostKey } from "@/lib/comms/channels";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Channel } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

type Person = NonNullable<Channel["holders"]>[number];

const RAIL: readonly { key: ChannelFilter; signal: "info" | "ok" | "warn" | "high" }[] = [
  { key: "operations", signal: "high" },
  { key: "networks", signal: "info" },
  { key: "private", signal: "warn" },
  { key: "direct", signal: "ok" },
];

export function TransmissionPlan({ filter, onFilter, onPick, actions }: { filter: ChannelFilter; onFilter: (f: ChannelFilter) => void; onPick: (id: string) => void; actions?: React.ReactNode }) {
  const m = useModules();
  const p = m.comms.plan;
  const { n } = useFormat();
  const channels = useArgos((s) => s.comChannels);
  const online = useArgos((s) => s.rtOnline.length);
  const rooms = useArgos((s) => s.voiceRooms);
  const groups = useMemo(() => groupChannels(channels), [channels]);
  const open = groups.operations.filter((g) => !g.closed);
  const closed = groups.operations.filter((g) => g.closed);
  const unread = totalUnread(channels);
  const calls = Object.values(rooms).filter((r) => r.length > 0).length;

  return (
    <div className="flex flex-col gap-4 p-3 pb-24 sm:p-4 sm:pb-24 lg:p-5 lg:pb-24">
      <ConsoleBand
        eyebrow={p.eyebrow}
        caption={p.caption}
        metrics={[
          { key: "unread", label: p.m_unread, value: n(unread), signal: unread > 0 ? "high" : undefined },
          { key: "channels", label: p.m_channels, value: n(channels.filter((c) => !c.closed).length) },
          { key: "online", label: p.m_online, value: n(online) },
          { key: "calls", label: p.m_calls, value: n(calls), signal: calls > 0 ? "ok" : undefined },
        ]}
        rail={RAIL.map((r) => ({ key: r.key, signal: r.signal, label: m.comms.list.filters[r.key], value: totalUnread(channels.filter((c) => passes(c, r.key))) }))}
        railLabel={p.rail}
        activeSegment={filter}
        onSegment={(k) => onFilter((k as ChannelFilter | null) ?? "all")}
        format={n}
        actions={actions}
      />

      {open.length === 0 && groups.networks.length === 0 ? (
        <EmptyState carte label={p.no_operation} />
      ) : (
        open.map((g) => <OperationSheet key={g.incidentId} group={g} onPick={onPick} />)
      )}

      {groups.networks.length > 0 && (
        <section aria-label={p.networks} className="flex flex-col gap-3">
          <Heading title={p.networks} hint={p.networks_hint} />
          <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {groups.networks.map((c) => (
              <li key={c.id}>
                <WideCard channel={c} sub={c.region} onPick={onPick} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {closed.length > 0 && (
        <section aria-label={p.closed_operations} className="flex flex-col gap-3">
          <Heading title={p.closed_operations} hint={p.closed_hint} />
          <ul className="carte divide-y divide-line overflow-hidden">
            {closed.map((g) => (
              <li key={g.incidentId} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <span className="min-w-0 flex-1 basis-56">
                  <span dir="auto" className="block truncate text-[13px] font-semibold text-fg [text-align:match-parent]">{g.title ?? g.incidentId}</span>
                  <span dir="ltr" className="block font-mono text-[11px] text-fg-3 [text-align:match-parent]">{g.incidentId}</span>
                </span>
                {g.channels.map((c) => (
                  <button key={c.id} type="button" className="btn-discret cible-tactile text-xs" onClick={() => onPick(c.id)}>
                    <Icon path={channelIcon(c)} size={13} />
                    {channelName(c, m)}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Heading({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      <p className="mt-0.5 text-xs text-fg-3">{hint}</p>
    </div>
  );
}

/** Une opération, en vue éclatée. */
function OperationSheet({ group: g, onPick }: { group: OperationGroup; onPick: (id: string) => void }) {
  const m = useModules();
  const p = m.comms.plan;
  const plan = useMemo(() => planOf(g), [g]);
  const mayOpen = useCan("incidents:view");
  const unreadLabel = useUnreadLabel();
  const internal: Record<PostKey, Channel[]> = { pco: [], pct: plan.pcts, far: plan.far ? [plan.far] : [] };
  // Un PC sans réseau ni cellule visible ici n'a pas de colonne : le plan d'un compte est celui de ses canaux.
  const posts = POSTS.filter((k) => internal[k].length > 0 || plan.liaisons.some((l) => l.cells[k].length > 0));
  // Une colonne par PC : écrites en entier, sinon Tailwind ne les génère pas.
  const grid = posts.length === 3 ? "lg:grid-cols-[11rem_repeat(3,minmax(0,1fr))]" : posts.length === 2 ? "lg:grid-cols-[11rem_repeat(2,minmax(0,1fr))]" : "lg:grid-cols-[11rem_minmax(0,1fr)]";

  return (
    <section aria-label={`${p.operation} ${g.incidentId}`} className="carte trame-console relative overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="surtitre flex items-center gap-2">
            <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-sec" />
            {p.operation}
            <span dir="ltr" className="font-mono text-fg-2">{g.incidentId}</span>
          </p>
          {g.title && <h2 dir="auto" className="mt-1 truncate text-base font-semibold text-fg [text-align:match-parent]">{g.title}</h2>}
        </div>
        <UnreadBadge n={g.unread} label={unreadLabel(g.unread)} />
        {mayOpen && (
          <Link href={incidentHref(g.incidentId)} className="btn-discret cible-tactile text-xs">
            {p.record}
            <Icon path={UI_ICONS.chevronRight} size={13} className="rtl:-scale-x-100" />
          </Link>
        )}
      </header>

      {(plan.common || plan.military) && (
        <div className={`grid gap-3 border-t border-line p-3 sm:p-4 ${plan.common && plan.military ? "md:grid-cols-2" : ""}`}>
          {plan.common && <WideCard channel={plan.common} onPick={onPick} />}
          {plan.military && <WideCard channel={plan.military} onPick={onPick} />}
        </div>
      )}

      {posts.length > 0 && (
        <div className="border-t border-line p-3 sm:p-4">
          <div className={`hidden gap-x-3 lg:grid ${grid}`}>
            <span />
            {posts.map((k) => (
              <PostHead key={k} post={k} internal={internal[k]} onPick={onPick} />
            ))}
          </div>
          <div className="flex flex-col gap-2 lg:hidden">
            {posts.flatMap((k) => internal[k]).map((c) => (
              <NetworkButton key={c.id} channel={c} onPick={onPick} />
            ))}
          </div>
          {plan.liaisons.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2.5">
              {plan.liaisons.map((row) => (
                <li key={row.channel.id}>
                  <Liaison row={row} posts={posts} grid={grid} onPick={onPick} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function PostHead({ post, internal, onPick }: { post: PostKey; internal: Channel[]; onPick: (id: string) => void }) {
  const m = useModules();
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface-2 p-3">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{m.organisation.groups[post]}</span>
        <SideMark side={post === "pco" ? "civil" : "military"} size="xs" />
      </div>
      <p className="text-[11px] text-fg-3">{m.comms.plan.post_sub[post]}</p>
      {internal.map((c) => (
        <NetworkButton key={c.id} channel={c} onPick={onPick} />
      ))}
    </div>
  );
}

/** Le réseau interne d'un PC. */
function NetworkButton({ channel: c, onPick }: { channel: Channel; onPick: (id: string) => void }) {
  const m = useModules();
  const unreadLabel = useUnreadLabel();
  return (
    <button
      type="button"
      onClick={() => onPick(c.id)}
      title={channelName(c, m)}
      className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-start text-xs font-medium text-fg transition-colors hover:border-sec/50 max-lg:min-h-[44px]"
    >
      <Icon path={channelIcon(c)} size={13} className="shrink-0 text-sec" />
      <span className="min-w-0 flex-1 truncate">
        <span className="lg:hidden">{channelName(c, m)}</span>
        <span className="max-lg:hidden">{m.comms.plan.own_network}{c.zone ? ` · ${c.zone}` : ""}</span>
      </span>
      <UnreadBadge n={c.unread} label={unreadLabel(c.unread)} />
    </button>
  );
}

/** Une liaison : la même fonction dans chaque PC, jointe d'un trait. Toute la ligne est une seule cible. */
function Liaison({ row, posts, grid, onPick }: { row: LiaisonRow; posts: readonly PostKey[]; grid: string; onPick: (id: string) => void }) {
  const m = useModules();
  const { channel: c, cells } = row;
  const lastLine = useLastLine();
  const unreadLabel = useUnreadLabel();
  return (
    <button
      type="button"
      onClick={() => onPick(c.id)}
      className={`group relative grid w-full gap-x-3 gap-y-2 rounded-xl border border-line bg-surface p-2.5 text-start transition-colors hover:border-sec/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--focus))] ${grid}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon path={channelIcon(c)} size={15} className="shrink-0 text-sec" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold leading-snug text-fg">{channelName(c, m)}</span>
          <span dir="auto" className="block truncate text-[11px] text-fg-3 [text-align:match-parent]">{lastLine(c)}</span>
        </span>
        <UnreadBadge n={c.unread} label={unreadLabel(c.unread)} />
      </span>
      {posts.map((k, i) => (
        <span key={k} className="relative flex min-w-0 flex-col justify-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-2">
          {/* Le trait qui joint les cellules de même niveau, dans la gouttière. */}
          {i > 0 && cells[k].length > 0 && <span aria-hidden className="absolute -start-3 top-1/2 hidden h-px w-3 bg-sec/60 lg:block" />}
          {cells[k].length === 0 ? <span aria-hidden className="text-xs text-fg-3">—</span> : cells[k].map((r) => <Holder key={r} role={r} holders={c.holders ?? []} />)}
        </span>
      ))}
    </button>
  );
}

/** Une fonction dans une liaison : son nom, qui la tient, s'il est là. */
function Holder({ role, holders }: { role: Role; holders: readonly Person[] }) {
  const m = useModules();
  const isMe = useIsMe();
  const online = useOnline();
  const name = (m.organisation.cells as Partial<Record<Role, string>>)[role] ?? m.roles[role];
  const held = holders.filter((x) => x.role === role);
  const mine = held.some((x) => isMe(x.matricule));
  const first = held.find((x) => online(x.matricule)) ?? held[0];
  return (
    <span className="flex min-w-0 flex-col">
      <span className={`truncate text-xs font-medium ${mine ? "text-sec" : "text-fg"}`}>{name}</span>
      <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-fg-3">
        {mine ? (
          m.comms.plan.here
        ) : first ? (
          <>
            <PresenceDot online={online(first.matricule)} />
            <span className="truncate">
              {nomAvecGrade(first)}
              {held.length > 1 ? ` +${held.length - 1}` : ""}
            </span>
          </>
        ) : (
          m.comms.plan.vacant
        )}
      </span>
    </span>
  );
}

/** Un canal en carte large : ce qu'il est, à qui il est ouvert, ce qu'on y a dit en dernier. */
function WideCard({ channel: c, sub, onPick }: { channel: Channel; sub?: string; onPick: (id: string) => void }) {
  const m = useModules();
  const { n } = useFormat();
  const lastLine = useLastLine();
  const unreadLabel = useUnreadLabel();
  const inCall = useArgos((s) => s.voiceRooms[c.id]?.length ?? 0);
  return (
    <button
      type="button"
      onClick={() => onPick(c.id)}
      className="flex h-full w-full items-start gap-3 rounded-xl border border-line bg-surface p-3.5 text-start shadow-card transition-colors hover:border-sec/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--focus))]"
    >
      <ChannelGlyph channel={c} size={40} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{channelName(c, m)}</span>
          {inCall > 0 && <Pill tone="green" size="sm" label={tpl(m.comms.list.in_call, { n: n(inCall) })} />}
          <UnreadBadge n={c.unread} label={unreadLabel(c.unread)} />
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-fg-3">
          {sub && <span>{sub}</span>}
          {c.audience === "joint" ? <span className="font-medium text-fg-2">{m.comms.audience.joint}</span> : <SideMark side={c.audience} size="xs" />}
        </span>
        <span className="flex items-baseline gap-2 text-xs text-fg-2">
          <span dir="auto" className="min-w-0 flex-1 truncate [text-align:match-parent]">{lastLine(c)}</span>
          {c.last && <EventTime at={c.last.at} className="shrink-0 text-[11px] text-fg-3" />}
        </span>
      </span>
    </button>
  );
}
