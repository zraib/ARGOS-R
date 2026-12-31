"use client";

// ============================================================================
// IRIS — répondre à une demande : la transmettre en un clic, la régler, la refuser
//
// Le serveur dit ce que ce compte peut faire de chaque demande (`canAnswer`,
// `canWithdraw`, `forwardTo`) ; ce composant ne fait que montrer ces gestes-là.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import type { DispatchNeed } from "@/lib/data/dispatch";
import type { DispatchResult } from "@/lib/store/slices/dispatch";
import { NoteModal, type NoteGesture } from "@/components/demandes/NoteModal";

/** Ce que le magasin envoie : la file d'un PC, ou les demandes reçues par un hôpital. */
export interface NeedSenders {
  forward: (id: string) => Promise<DispatchResult>;
  settle: (id: string, note: string) => Promise<DispatchResult>;
  refuse: (id: string, note: string) => Promise<DispatchResult>;
}

export function NeedGestures({ need, send }: { need: DispatchNeed; send: NeedSenders }) {
  const m = useModules();
  const d = m.demandes;
  const me = useArgos((s) => s.sessionUser?.matricule);
  const showToast = useArgos((s) => s.showToast);
  const [open, setOpen] = useState<NoteGesture | null>(null);
  const [busy, setBusy] = useState(false);
  const { forwardTo } = need;
  // Retirer la sienne passe avant la refuser : c'est le même geste, dit autrement.
  const end: NoteGesture | null = need.canWithdraw && (need.by === me || !need.canAnswer) ? "withdraw" : need.canAnswer ? "refuse" : null;
  if (!need.canAnswer && !end) return null;

  const pass = async () => {
    if (!forwardTo) return;
    setBusy(true);
    const res = await send.forward(need.id);
    setBusy(false);
    showToast(res.ok ? tpl(d.forwarded, { id: need.id, at: d.at[forwardTo] }) : (res.message ?? m.poste.err[res.reason]));
  };
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
      {end && (
        <button type="button" className="btn-discret cible-tactile justify-center text-xs" onClick={() => setOpen(end)}>
          {d[end]}
        </button>
      )}
      {need.canAnswer && (
        <button type="button" className="btn-secondaire cible-tactile justify-center px-3 py-1.5 text-xs" onClick={() => setOpen("settle")}>
          <Icon path={UI_ICONS.check} size={13} strokeWidth={2.4} />
          {d.settle}
        </button>
      )}
      {forwardTo && (
        <button type="button" className="btn-secondaire cible-tactile justify-center px-3 py-1.5 text-xs" disabled={busy} onClick={() => void pass()}>
          <Icon path={UI_ICONS.send} size={13} />
          {tpl(d.forward, { at: d.at[forwardTo] })}
        </button>
      )}
      {open && <NoteModal need={need} gesture={open} send={open === "settle" ? send.settle : send.refuse} onClose={() => setOpen(null)} />}
    </div>
  );
}
