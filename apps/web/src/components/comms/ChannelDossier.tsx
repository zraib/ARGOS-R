"use client";

// ============================================================================
// IRIS — le dossier d'un canal : à quoi il sert, qui y est (rangés par poste,
// présence comprise), ses pièces jointes, et les gestes d'un canal privé.
// ============================================================================

import { useMemo, useState } from "react";
import { ChannelGlyph, Portrait } from "@/components/comms/marks";
import { EndModal, InviteModal, RenameModal } from "@/components/comms/ChannelModals";
import { useIsMe, useOnline, useRoleLabel } from "@/components/comms/useComms";
import { SideMark } from "@/components/console";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { fetchAttachmentBlob, formatBytes } from "@/lib/comms/attachments";
import { channelName, membersByPost } from "@/lib/comms/channels";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { ROLE_GROUPS } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Channel, ChannelAttachment, ChannelMember } from "@/lib/types";

const ORDER = ROLE_GROUPS.map((g) => g.key);
const NONE: ChannelMember[] = [];
type Window = "invite" | "rename" | "leave" | "close";

export function ChannelDossier({ channel: c, onClose, onPick, onGone }: { channel: Channel; onClose: () => void; onPick: (id: string) => void; onGone: () => void }) {
  const m = useModules();
  const d = m.comms.dossier;
  const { n } = useFormat();
  const isMe = useIsMe();
  const online = useOnline();
  const thread = useArgos((s) => s.comThreads[c.id]);
  const removeFromChannel = useArgos((s) => s.removeFromChannel);
  const showToast = useArgos((s) => s.showToast);
  const [open, setOpen] = useState<Window | null>(null);
  const members = thread?.members ?? NONE;
  const inside = useMemo(() => members.filter((p) => p.basis === "member"), [members]);
  const invited = members.filter((p) => p.basis === "invited");
  const groups = useMemo(() => membersByPost(inside, ORDER), [inside]);
  const files = useMemo(() => (thread?.messages ?? []).flatMap((x) => (x.attachment && !x.deletedAt ? [{ id: x.id, who: x.who, att: x.attachment }] : [])).reverse(), [thread?.messages]);
  const mine = c.kind === "private" && c.basis === "member" && !c.closed;
  const owner = mine && isMe(c.owner);
  const about = c.key ? m.comms.about[c.key] : c.kind === "private" ? m.comms.about_private : m.comms.about_direct;

  const remove = async (p: ChannelMember) => {
    const res = await removeFromChannel(c.id, p.matricule);
    showToast(res.ok ? tpl(d.removed, { name: nomAvecGrade(p) }) : (res.message ?? m.comms.manage.failed));
  };
  const person = (p: ChannelMember) => (
    <Person key={p.matricule} person={p} online={online(p.matricule)} owner={c.owner?.toLowerCase() === p.matricule.toLowerCase()} onPick={onPick} onRemove={owner && !isMe(p.matricule) ? () => void remove(p) : undefined} />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="surtitre flex min-w-0 flex-1 items-center gap-2">
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-sec" />
          {d.title}
        </h2>
        <button type="button" onClick={onClose} aria-label={d.close} title={d.close} className="cible-tactile -me-2 flex h-8 w-8 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg">
          <Icon path={UI_ICONS.close} size={15} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 pb-24">
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <ChannelGlyph channel={c} size={44} />
            <div className="min-w-0">
              <p dir="auto" className="text-[15px] font-semibold leading-snug text-fg [text-align:match-parent]">{channelName(c, m)}</p>
              {c.incidentId ? <p dir="ltr" className="font-mono text-[11px] text-fg-3 [text-align:match-parent]">{c.incidentId}</p> : c.region && <p className="text-xs text-fg-3">{c.region}</p>}
            </div>
          </div>
          <p className="text-[13px] leading-relaxed text-fg-2">{about}</p>
          {c.kind !== "direct" && (
            <p className="flex items-center gap-2 text-xs font-medium text-fg-2">
              {c.audience === "joint" ? m.comms.reads.joint : <SideMark side={c.audience} />}
              {c.audience !== "joint" && <span className="text-fg-3">{m.comms.reads[c.audience]}</span>}
            </p>
          )}
          {c.kind === "liaison" && (
            <p className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs leading-relaxed text-fg-2">
              <span className="font-semibold text-fg">{d.arbitration}</span>
              {". "}
              {d.arbitration_txt}
            </p>
          )}
        </section>

        {mine && (
          <section aria-label={d.manage} className="flex flex-col gap-2">
            <h3 className="surtitre">{d.manage}</h3>
            <div className="flex flex-wrap gap-2">
              {owner && (
                <>
                  <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => setOpen("invite")}>
                    <Icon path={UI_ICONS.plus} size={13} />
                    {d.invite}
                  </button>
                  <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setOpen("rename")}>
                    <Icon path={UI_ICONS.edit} size={13} />
                    {d.rename}
                  </button>
                </>
              )}
              <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setOpen("leave")}>
                <Icon path={UI_ICONS.logout} size={13} className="rtl:-scale-x-100" />
                {d.leave}
              </button>
              {owner && (
                <button type="button" className="btn-discret cible-tactile text-xs text-red-700 dark:text-danger-400" onClick={() => setOpen("close")}>
                  <Icon path={UI_ICONS.archive} size={13} />
                  {d.close_channel}
                </button>
              )}
            </div>
          </section>
        )}

        <section aria-label={d.members} className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="surtitre">{d.members}</h3>
            {inside.length > 0 && <span className="text-[11px] tabular-nums text-fg-3">{tpl(m.comms.plan.members_online, { n: n(inside.filter((p) => online(p.matricule)).length), total: n(inside.length) })}</span>}
          </div>
          {thread && inside.length === 0 && <EmptyState label={d.nobody} />}
          {groups.map((g) => (
            <div key={g.key}>
              {c.kind !== "direct" && <p className="mb-1 text-xs font-semibold text-fg-2">{g.key === "other" ? d.other : m.organisation.groups[g.key]}</p>}
              <ul className="flex flex-col">{g.members.map(person)}</ul>
            </div>
          ))}
          {invited.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold text-fg-2">{d.invited}</p>
              <ul className="flex flex-col">{invited.map(person)}</ul>
            </div>
          )}
        </section>

        <section aria-label={d.files} className="flex flex-col gap-2">
          <h3 className="surtitre">{d.files}</h3>
          {files.length === 0 ? (
            <p className="text-xs text-fg-3">{d.no_files}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
              {files.map((f) => (
                <FileRow key={f.id} att={f.att} who={f.who} />
              ))}
            </ul>
          )}
        </section>
      </div>

      {open === "invite" && <InviteModal channel={c} members={members} onClose={() => setOpen(null)} />}
      {open === "rename" && <RenameModal channel={c} onClose={() => setOpen(null)} />}
      {(open === "leave" || open === "close") && (
        <EndModal
          channel={c}
          members={members}
          act={open}
          onClose={() => setOpen(null)}
          onDone={() => {
            const left = open === "leave";
            setOpen(null);
            if (left) onGone();
          }}
        />
      )}
    </div>
  );
}

function Person({ person: p, online, owner, onPick, onRemove }: { person: ChannelMember; online: boolean; owner: boolean; onPick: (id: string) => void; onRemove?: () => void }) {
  const m = useModules();
  const d = m.comms.dossier;
  const isMe = useIsMe();
  const roleLabel = useRoleLabel();
  const openDirect = useArgos((s) => s.openDirect);
  const showToast = useArgos((s) => s.showToast);
  const name = nomAvecGrade(p);
  const write = async () => {
    const res = await openDirect(p.matricule);
    if (res.ok) onPick(res.data);
    else showToast(res.message ?? m.comms.manage.failed);
  };
  const button = "cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg";
  return (
    <li className="flex items-center gap-2.5 py-1.5">
      <Portrait name={p.nom} initials={p.initials} side={p.side} size={32} online={online} />
      <span className="min-w-0 flex-1">
        <span dir="auto" className="block truncate text-[13px] font-medium text-fg [text-align:match-parent]">{isMe(p.matricule) ? `${name} (${m.comms.you.toLowerCase()})` : name}</span>
        <span className="block truncate text-[11px] text-fg-3" title={roleLabel(p.role)}>{owner ? `${d.owner} · ` : ""}{roleLabel(p.role)}</span>
      </span>
      {!isMe(p.matricule) && p.role && (
        <button type="button" onClick={() => void write()} aria-label={tpl(d.write_to, { name })} title={tpl(d.write_to, { name })} className={button}>
          <Icon path={NAV_ICONS.comms} size={15} />
        </button>
      )}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={tpl(p.basis === "invited" ? d.withdraw : d.remove, { name })} title={tpl(p.basis === "invited" ? d.withdraw : d.remove, { name })} className={button}>
          <Icon path={UI_ICONS.close} size={14} />
        </button>
      )}
    </li>
  );
}

function FileRow({ att, who }: { att: ChannelAttachment; who: string }) {
  const download = async () => {
    const blob = await fetchAttachmentBlob(att.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = att.name;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <li>
      <button type="button" onClick={() => void download()} className="flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-start transition-colors hover:bg-surface-3">
        <Icon path={att.mime.startsWith("image/") ? UI_ICONS.camera : UI_ICONS.file} size={15} className="shrink-0 text-sec" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-fg">{att.name}</span>
          <span className="block truncate text-[11px] text-fg-3">{who} · {formatBytes(att.bytes)}</span>
        </span>
        <Icon path={UI_ICONS.download} size={13} className="shrink-0 text-fg-3" />
      </button>
    </li>
  );
}
