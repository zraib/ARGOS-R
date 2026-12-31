"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SideMark } from "@/components/console";
import { nomAvecGrade } from "@/lib/data/users";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useModules } from "@/lib/store";
import type { ChannelInvitation } from "@/lib/types";

/** Une invitation à un canal privé : qui l'envoie, à qui il est ouvert, accepter ou décliner. */
export function InvitationCard({ invitation: i, onJoined }: { invitation: ChannelInvitation; onJoined: (channelId: string) => void }) {
  const c = useModules().comms;
  const v = c.invitation;
  const { n, when } = useFormat();
  const answer = useArgos((s) => s.answerInvitation);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const say = async (accept: boolean) => {
    setBusy(true);
    const res = await answer(i.channelId, accept);
    setBusy(false);
    if (!res.ok) {
      showToast(res.message ?? c.manage.failed);
      return;
    }
    showToast(accept ? tpl(v.joined, { name: i.name }) : v.declined);
    if (accept) onJoined(i.channelId);
  };
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-sec/40 bg-sec/[0.06] p-3">
      <div className="min-w-0">
        <p dir="auto" className="truncate text-[13px] font-semibold text-fg [text-align:match-parent]">{i.name}</p>
        <p className="mt-0.5 text-xs text-fg-2">
          {tpl(v.by, { name: nomAvecGrade(i.by) })}
          <span className="text-fg-3"> · {when(i.at)} · {i.members === 1 ? v.members_one : tpl(v.members_many, { n: n(i.members) })}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {i.audience === "joint" ? <span className="text-[11px] font-medium text-fg-2">{c.audience.joint}</span> : <SideMark side={i.audience} />}
        <span className="flex-1" />
        <button type="button" className="btn-discret cible-tactile text-xs" disabled={busy} onClick={() => void say(false)}>
          {v.decline}
        </button>
        <button type="button" className="btn-primaire cible-tactile text-xs" disabled={busy} onClick={() => void say(true)}>
          <Icon path={UI_ICONS.check} size={13} />
          {v.accept}
        </button>
      </div>
    </article>
  );
}
