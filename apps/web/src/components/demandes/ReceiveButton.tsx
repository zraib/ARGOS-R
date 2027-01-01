"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";

/** Celui qui attend le convoi dit qu'il est là : la demande est satisfaite. */
export function ReceiveButton({ need }: { need: DispatchNeed }) {
  const m = useModules();
  const w = m.demandes.service;
  const receive = useArgos((s) => s.receiveRequest);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  if (!need.canReceive) return null;
  const say = async () => {
    setBusy(true);
    const res = await receive(need.id);
    setBusy(false);
    showToast(res.ok ? tpl(w.received, { id: need.id }) : (res.message ?? m.poste.err[res.reason]));
  };
  return (
    <div className="flex flex-col gap-1.5 max-sm:w-full sm:max-w-[16rem] sm:items-end sm:text-end">
      <button type="button" className="btn-primaire cible-tactile justify-center px-3 py-1.5 text-xs" disabled={busy} onClick={() => void say()}>
        <Icon path={UI_ICONS.check} size={14} strokeWidth={2.4} />
        {w.receive}
      </button>
      <p className="text-[11px] leading-snug text-fg-3">{w.receive_hint}</p>
    </div>
  );
}
