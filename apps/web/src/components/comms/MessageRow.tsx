"use client";

import { useEffect, useState } from "react";
import { Attachment } from "@/components/comms/Attachment";
import { DeployedShortcut } from "@/components/comms/DeployedShortcut";
import { FlashStatus } from "@/components/comms/FlashStatus";
import { FlashMark, Portrait } from "@/components/comms/marks";
import { Receipt } from "@/components/comms/Receipt";
import { useIsMe, useRoleLabel } from "@/components/comms/useComms";
import { Icon } from "@/components/ui/Icon";
import type { ThreadLine } from "@/lib/comms/channels";
import { receiptState } from "@/lib/comms/receipts";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Channel, ChannelMember, ChannelThread } from "@/lib/types";

/** Ceux qui partagent tout message d'un canal militaire ; les autres, les leurs. */
const SHARES_ALL: readonly Role[] = ["coia", "strategic", "far_chef", "far_operations"];
/** Une suppression ne se reprend pas : le second geste vient dans ce délai, ou rien ne se passe. */
const CONFIRM_MS = 4_000;

export function MessageRow({
  channel: c, line, members, other, marks, readers,
}: {
  channel: Channel;
  line: ThreadLine;
  members: readonly ChannelMember[];
  /** Le correspondant, dans une conversation directe. */
  other?: string;
  marks: Pick<ChannelThread, "read" | "delivered">;
  /** Sous mon dernier message d'un canal privé : ceux qui l'ont lu. */
  readers?: readonly ChannelMember[];
}) {
  const { message: x, head } = line;
  const m = useModules();
  const h = m.comms.thread;
  const { time } = useFormat();
  const isMe = useIsMe();
  const roleLabel = useRoleLabel();
  const author = useArgos((s) => s.comContacts.find((p) => p.matricule.toLowerCase() === x.author?.toLowerCase()));

  if (x.event) {
    return (
      <p className="my-1.5 text-center text-[11px] text-fg-3">
        {tpl(h.events[x.event], { name: x.who, txt: x.txt })} · {time(x.at)}
      </p>
    );
  }

  const mine = isMe(x.author);
  const known = members.find((p) => p.matricule.toLowerCase() === x.author?.toLowerCase()) ?? author;
  const gone = !!x.deletedAt;
  const flash = !!x.flash && !gone;
  const everyone = readers && readers.length > 0 && readers.length === members.filter((p) => p.basis === "member" && !isMe(p.matricule)).length;

  return (
    <article className={`group relative flex gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-surface-3/60 focus-within:bg-surface-3/60 ${head ? "mt-3" : ""} ${flash ? "bg-danger-500/[0.06]" : ""}`}>
      {mine && <span aria-hidden className="absolute inset-y-1 start-0 w-0.5 rounded-full bg-sec" />}
      <span className="w-9 shrink-0">
        {head ? (
          <Portrait name={x.who} initials={x.initials} side={known?.side} />
        ) : (
          <span className="block pt-0.5 text-center text-[10px] tabular-nums text-fg-3 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">{time(x.at)}</span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        {head && (
          <div className="mb-0.5">
            <p className="flex flex-wrap items-center gap-x-1.5 leading-snug">
              <span className="text-[13px] font-semibold text-fg">{mine ? m.comms.you : x.who}</span>
              {x.author && !mine && <DeployedShortcut matricule={x.author} />}
              {!mine && c.audience === "joint" && known?.side === "civil" && (
                <span className="rounded-md border border-dashed border-line-strong px-1.5 text-[11px] font-medium leading-[18px] text-fg-2">{m.moyens.account_civil}</span>
              )}
              <time dateTime={x.at} className="ms-0.5 text-[11px] tabular-nums text-fg-3">{time(x.at)}</time>
            </p>
            {known && <p className="text-[11px] leading-snug text-fg-3">{roleLabel(known.role)}</p>}
          </div>
        )}
        {x.sharedFrom && (
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-3">
            <Icon path={UI_ICONS.shuffle} size={11} className="shrink-0" />
            {tpl(h.shared_from, { name: x.sharedFrom })}
          </p>
        )}
        {flash && (
          <p className="mb-1 mt-0.5">
            <FlashMark />
          </p>
        )}
        {gone && (
          <p className="mt-0.5 flex items-center gap-1.5 text-xs italic text-fg-3">
            <Icon path={UI_ICONS.trash} size={12} className="shrink-0" />
            {x.txt || x.attachment ? h.deleted_control : h.deleted}
          </p>
        )}
        {x.txt && (
          <p dir="auto" className={`whitespace-pre-wrap break-words text-sm leading-relaxed [text-align:match-parent] ${gone ? "text-fg-3 line-through" : flash ? "font-semibold text-fg" : "text-fg"}`}>
            {x.txt}
          </p>
        )}
        {x.attachment && <Attachment att={x.attachment} />}
        {flash && <FlashStatus channel={c} message={x} />}
        {readers && readers.length > 0 && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-fg-3">
            <Icon path={UI_ICONS.eye} size={11} className="shrink-0" />
            {everyone ? h.read_by_all : tpl(h.read_by, { names: readers.map(nomAvecGrade).join(", ") })}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-start gap-1">
        {!gone && <Actions channel={c} messageId={x.id} mine={mine} />}
        {mine && !gone && other && (
          <span className="pt-1">
            <Receipt state={receiptState(x.id, other, marks)} />
          </span>
        )}
      </div>
      {!head && <time dateTime={x.at} className="sr-only">{time(x.at)}</time>}
    </article>
  );
}

function Actions({ channel: c, messageId, mine }: { channel: Channel; messageId: number; mine: boolean }) {
  const m = useModules();
  const h = m.comms.thread;
  const role = useArgos((s) => s.role);
  const share = useArgos((s) => s.shareMessage);
  const erase = useArgos((s) => s.eraseMessage);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [asking]);

  const mayShare = c.canShare && (mine || SHARES_ALL.includes(role));
  if (!mayShare && !mine) return null;
  const run = async (act: () => ReturnType<typeof share>, said: string) => {
    setBusy(true);
    const res = await act();
    setBusy(false);
    showToast(res.ok ? said : (res.message ?? m.comms.manage.failed));
  };
  const button = "cible-tactile flex h-7 min-w-7 items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition-colors disabled:opacity-40";
  return (
    <div
      role="group"
      aria-label={h.actions}
      className={`flex items-center gap-0.5 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100 ${asking ? "" : "opacity-0"}`}
    >
      {mayShare && (
        <button type="button" disabled={busy} title={h.share} aria-label={h.share} onClick={() => void run(() => share(c.id, messageId), h.shared)} className={`${button} text-fg-3 hover:bg-surface hover:text-fg`}>
          <Icon path={UI_ICONS.shuffle} size={13} />
        </button>
      )}
      {mine &&
        (asking ? (
          <button type="button" autoFocus disabled={busy} onClick={() => void run(() => erase(c.id, messageId), h.erased)} className={`${button} bg-danger-500/10 text-red-700 dark:text-danger-400`}>
            {h.erase_confirm}
          </button>
        ) : (
          <button type="button" disabled={busy} title={h.erase} aria-label={h.erase} onClick={() => setAsking(true)} className={`${button} text-fg-3 hover:bg-surface hover:text-red-700 dark:hover:text-danger-400`}>
            <Icon path={UI_ICONS.trash} size={13} />
          </button>
        ))}
    </div>
  );
}
