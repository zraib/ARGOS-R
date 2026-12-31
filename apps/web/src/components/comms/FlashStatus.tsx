"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Portrait } from "@/components/comms/marks";
import { useOnline, useRoleLabel } from "@/components/comms/useComms";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { sortRecipients } from "@/lib/comms/flash";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Channel, ChannelMessage, FlashRecipient } from "@/lib/types";

/** Sous un message Flash du fil : combien l'ont accusé, qui l'on attend encore, et mon propre accusé s'il manque. */
export function FlashStatus({ channel: c, message: x }: { channel: Channel; message: ChannelMessage }) {
  const m = useModules().comms;
  const f = m.flash;
  const { n } = useFormat();
  const ackFlash = useArgos((s) => s.ackFlash);
  const showToast = useArgos((s) => s.showToast);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useId();
  if (!x.flash) return null;
  const { acked, total, mine } = x.flash;
  const all = acked >= total;
  const ack = async () => {
    setBusy(true);
    const res = await ackFlash(c.id, x.id);
    setBusy(false);
    showToast(res.ok ? f.acked : (res.message ?? f.ack_failed));
  };
  return (
    <div className="mt-1.5 max-w-xl">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span aria-hidden className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-3">
          <span className={`block h-full rounded-full transition-[width] ${all ? "bg-emerald-500" : "bg-danger-500"}`} style={{ width: `${total === 0 ? 100 : Math.round((acked / total) * 100)}%` }} />
        </span>
        <button type="button" aria-expanded={open} aria-controls={list} onClick={() => setOpen((v) => !v)} title={open ? f.hide : f.show} className="cible-tactile inline-flex items-center gap-1 text-xs font-medium text-fg-2 hover:text-fg">
          {all ? f.progress_all : tpl(f.progress, { n: n(acked), total: n(total) })}
          <Icon path={UI_ICONS.chevronDown} size={12} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {mine && (
          <button type="button" disabled={busy} onClick={() => void ack()} className="btn-primaire cible-tactile text-xs">
            <Icon path={UI_ICONS.check} size={13} />
            {f.ack_mine}
          </button>
        )}
      </div>
      {open && (
        <div id={list}>
          <Recipients channelId={c.id} messageId={x.id} acked={acked} />
        </div>
      )}
    </div>
  );
}

function Recipients({ channelId, messageId, acked }: { channelId: string; messageId: number; acked: number }) {
  const m = useModules().comms;
  const { n, time } = useFormat();
  const online = useOnline();
  const roleLabel = useRoleLabel();
  const [people, setPeople] = useState<FlashRecipient[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Relue à chaque accusé : le compte change, la liste suit.
  useEffect(() => {
    let live = true;
    void api.getFlashRecipients(channelId, messageId).catch(() => null).then((res) => {
      if (!live) return;
      if (res?.data) setPeople(res.data);
      setFailed(!res?.data);
    });
    return () => {
      live = false;
    };
  }, [channelId, messageId, acked]);
  // Ouverte en bas du fil, la liste tomberait sous la saisie.
  const box = useRef<HTMLDivElement>(null);
  const loaded = people !== null;
  useEffect(() => {
    if (loaded) box.current?.scrollIntoView({ block: "nearest" });
  }, [loaded]);
  if (!people) return <p role="status" className="mt-2 text-xs text-fg-3">{failed ? m.flash.list_failed : m.list.loading}</p>;
  const sorted = sortRecipients(people, online);
  const groups = [
    { key: "waiting", label: tpl(m.flash.waiting, { n: n(sorted.filter((p) => !p.at).length) }), people: sorted.filter((p) => !p.at) },
    { key: "acked", label: tpl(m.flash.received, { n: n(sorted.filter((p) => p.at).length) }), people: sorted.filter((p) => p.at) },
  ].filter((g) => g.people.length > 0);
  return (
    <div ref={box} className="mt-2 flex flex-col gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label}>
          <h4 className={`text-[11px] font-semibold ${g.key === "waiting" ? "text-amber-800 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}`}>{g.label}</h4>
          <ul className="grid gap-x-4 sm:grid-cols-2">
            {g.people.map((p) => (
              <li key={p.matricule} className="flex items-center gap-2.5 py-1.5">
                <Portrait name={p.nom} initials={p.initials} side={p.side} size={28} online={online(p.matricule)} />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="line-clamp-2 text-xs font-medium leading-snug text-fg [text-align:match-parent]">{nomAvecGrade(p)}</span>
                  <span className="block truncate text-[11px] text-fg-3" title={roleLabel(p.role)}>{roleLabel(p.role)}</span>
                </span>
                {p.at && <time dateTime={p.at} className="shrink-0 text-[11px] font-medium tabular-nums text-fg-2">{time(p.at)}</time>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
