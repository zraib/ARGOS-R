"use client";

// ============================================================================
// IRIS — un canal ouvert : son en-tête, l'appel en cours, le fil, la saisie
//
// Le fil se lit comme un journal de transmissions : qui, dans quelle fonction,
// à quelle heure. Une journée, une prise de parole et « non lus » s'y marquent.
// Un compte qui lit au titre du commandement ou du contrôle le voit écrit.
// ============================================================================

import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SideMark } from "@/components/console";
import { CallButton, CallStrip } from "@/components/comms/CallStrip";
import { ChannelGlyph } from "@/components/comms/marks";
import { MessageComposer } from "@/components/comms/MessageComposer";
import { MessageRow } from "@/components/comms/MessageRow";
import { TypingIndicator } from "@/components/comms/TypingIndicator";
import { useOnline, useRoleLabel } from "@/components/comms/useComms";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { channelName, channelPlace, threadLines } from "@/lib/comms/channels";
import { readersOf } from "@/lib/comms/receipts";
import { isToday, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Channel } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

/** En deçà de cette distance du bas, le fil suit les messages qui arrivent. */
const STICK_PX = 80;

export function ThreadPane({ channel: c, dossierOpen, onDossier, onBack }: { channel: Channel; dossierOpen: boolean; onDossier: () => void; onBack: () => void }) {
  const m = useModules();
  const h = m.comms.thread;
  const thread = useArgos((s) => s.comThreads[c.id]);
  const openThread = useArgos((s) => s.openThread);
  const loadOlder = useArgos((s) => s.loadOlder);
  const setActive = useArgos((s) => s.rtSetActiveChannel);
  const typing = useArgos((s) => s.rtTyping[c.id]);
  const me = useArgos((s) => s.sessionUser?.matricule);
  const [failed, setFailed] = useState(false);
  const [older, setOlder] = useState(false);
  const [below, setBelow] = useState(false);
  // Où en était la lecture en ouvrant : le trait « non lus » ne bouge plus ensuite.
  const [readAtOpening] = useState(() => (c.unread > 0 ? c.readUpTo : 0));
  const box = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const stick = useRef(true);

  useEffect(() => {
    setActive(c.id);
    return () => setActive(null);
  }, [c.id, setActive]);

  useEffect(() => {
    let live = true;
    void openThread(c.id).then((r) => {
      if (live) setFailed(r === "error");
    });
    return () => {
      live = false;
    };
  }, [c.id, openThread]);

  const messages = thread?.messages;
  const lines = useMemo(() => threadLines(messages ?? [], me, readAtOpening), [messages, me, readAtOpening]);
  const lastId = messages?.at(-1)?.id ?? 0;

  // À l'ouverture : le premier non lu, sinon le bas. Ensuite, le fil ne suit que si l'on est en bas.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !messages) return;
    if (!placed.current) {
      placed.current = true;
      if (marker.current) el.scrollTop = marker.current.offsetTop - 24;
      else el.scrollTop = el.scrollHeight;
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
      return;
    }
    if (stick.current) el.scrollTop = el.scrollHeight;
    else setBelow(true);
    // Un message de plus, ou « écrit… » : pas une relecture du même fil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, !!messages, typing]);

  const toBottom = () => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
    stick.current = true;
    setBelow(false);
  };
  const more = async () => {
    const el = box.current;
    if (!el || older) return;
    setOlder(true);
    const before = el.scrollHeight - el.scrollTop;
    await loadOlder(c.id);
    setOlder(false);
    // Ce qu'on lisait reste en place, l'ancien s'ajoute au-dessus.
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight - before;
    });
  };

  const other = c.kind === "direct" && c.basis === "member" ? c.person?.matricule : undefined;
  // « Lu par » sous mon dernier message d'un canal privé.
  const myLast = c.kind === "private" ? messages?.findLast((x) => !x.event && !x.deletedAt && x.author?.toLowerCase() === me?.toLowerCase())?.id : undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ThreadHeader channel={c} dossierOpen={dossierOpen} onDossier={onDossier} onBack={onBack} />
      <CallStrip channel={c} />

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={box}
          role="log"
          aria-label={tpl(h.label, { name: channelName(c, m) })}
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
            if (stick.current && below) setBelow(false);
          }}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-2 py-4 focus-visible:-outline-offset-2"
        >
          <div className="mx-auto flex w-full max-w-[60rem] flex-col px-3 sm:px-5">
            {!thread ? (
              failed ? (
                <EmptyState label={h.load_error}>
                  <button type="button" className="btn-secondaire mx-auto mt-3 text-sm" onClick={() => void openThread(c.id).then((r) => setFailed(r === "error"))}>
                    <Icon path={UI_ICONS.refresh} size={14} />
                    {m.comms.list.retry}
                  </button>
                </EmptyState>
              ) : (
                <Skeleton label={m.comms.list.loading} />
              )
            ) : (
              <>
                {thread.more && (
                  <button type="button" disabled={older} onClick={() => void more()} className="btn-discret cible-tactile mx-auto mb-2 text-xs">
                    <Icon path={UI_ICONS.clock} size={13} />
                    {h.older}
                  </button>
                )}
                {lines.length === 0 && <EmptyState label={c.canWrite ? h.empty : h.empty_read} />}
                {lines.map((line) => (
                  <Fragment key={line.message.id}>
                    {line.newDay && <DayMark at={line.message.at} />}
                    {line.firstUnread && (
                      <div ref={marker} className="my-2 flex items-center gap-3 text-[11px] font-semibold text-red-700 dark:text-danger-400">
                        <span aria-hidden className="h-px flex-1 bg-danger-500/50" />
                        {h.unread_from}
                        <span aria-hidden className="h-px flex-1 bg-danger-500/50" />
                      </div>
                    )}
                    <MessageRow
                      channel={c}
                      line={line}
                      members={thread.members}
                      other={other}
                      marks={thread}
                      readers={line.message.id === myLast ? readersOf(line.message.id, me, thread.members, thread) : undefined}
                    />
                  </Fragment>
                ))}
                {typing && (
                  <div className="mt-3">
                    <TypingIndicator nom={typing.nom} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {below && (
          <button type="button" onClick={toBottom} className="btn-primaire cible-tactile absolute bottom-3 start-1/2 -translate-x-1/2 text-xs shadow-raised rtl:translate-x-1/2">
            <Icon path={UI_ICONS.chevronDown} size={13} />
            {h.jump}
          </button>
        )}
      </div>

      <MessageComposer key={c.id} channel={c} onSent={toBottom} covered={!dossierOpen} />
    </div>
  );
}

function ThreadHeader({ channel: c, dossierOpen, onDossier, onBack }: { channel: Channel; dossierOpen: boolean; onDossier: () => void; onBack: () => void }) {
  const m = useModules();
  const t = useDict();
  const h = m.comms.thread;
  const roleLabel = useRoleLabel();
  const online = useOnline();
  const mayOpen = useCan("incidents:view");
  const place = channelPlace(c);
  const direct = c.kind === "direct" && c.basis === "member" ? c.person : undefined;
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-line bg-surface px-3 py-2.5 sm:gap-x-3 sm:px-4">
      <button type="button" onClick={onBack} aria-label={h.back_to_plan} title={h.back_to_plan} className="cible-tactile -ms-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg">
        <Icon path={UI_ICONS.arrowLeft} size={16} className="rtl:-scale-x-100" />
      </button>
      <ChannelGlyph channel={c} />
      <div className="min-w-0 flex-1">
        <h2 dir="auto" className="truncate text-[15px] font-semibold leading-tight text-fg [text-align:match-parent]">{channelName(c, m)}</h2>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-3">
          {direct ? (
            <>
              <span className={online(direct.matricule) ? "font-medium text-emerald-700 dark:text-emerald-400" : ""}>{online(direct.matricule) ? t.ch_online : t.ch_offline}</span>
              <span className="truncate">{roleLabel(direct.role)}</span>
            </>
          ) : (
            place &&
            (c.incidentId && mayOpen ? (
              <Link href={incidentHref(c.incidentId)} title={h.open_incident} className="truncate hover:text-fg hover:underline">
                {place}
              </Link>
            ) : (
              <span className="truncate">{place}</span>
            ))
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {c.kind !== "direct" && (c.audience === "joint" ? <span className="text-[11px] font-medium text-fg-2 max-md:hidden">{m.comms.audience.joint}</span> : <SideMark side={c.audience} className="max-md:hidden" />)}
        {direct?.side === "civil" && <SideMark side="civil" className="max-sm:hidden" />}
        {c.closed && <Pill tone="gray" label={m.comms.list.channel_closed} size="sm" />}
        <CallButton channel={c} />
        <button
          type="button"
          onClick={onDossier}
          aria-pressed={dossierOpen}
          aria-label={h.dossier}
          title={h.dossier}
          className={`cible-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-surface-3 hover:text-fg ${dossierOpen ? "bg-surface-3 text-fg" : "text-fg-2"}`}
        >
          <Icon path={UI_ICONS.info} size={16} />
        </button>
      </div>
      {c.basis !== "member" && (
        <p className="flex w-full items-center gap-1.5 text-xs text-fg-2">
          <Icon path={UI_ICONS.eye} size={13} className="shrink-0 text-sec" />
          {c.basis === "command" ? h.command : h.observer}
        </p>
      )}
    </header>
  );
}

function DayMark({ at }: { at: string }) {
  const h = useModules().comms.thread;
  const f = useFormat();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const label = isToday(at) ? h.today : new Date(at).toDateString() === yesterday.toDateString() ? h.yesterday : f.dateLong(at);
  return (
    <div className="my-3 flex items-center gap-3 first:mt-0">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <span className="surtitre">{label}</span>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </div>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex animate-pulse flex-col gap-5 pt-2 motion-reduce:animate-none">
      {[64, 40, 72, 52].map((w) => (
        <div key={w} className="flex gap-3">
          <span className="h-9 w-9 shrink-0 rounded-lg bg-surface-3" />
          <span className="flex flex-1 flex-col gap-2 pt-1">
            <span className="h-2.5 w-32 rounded bg-surface-3" />
            <span className="h-2.5 rounded bg-surface-3" style={{ width: `${w}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}
