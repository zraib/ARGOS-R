"use client";

// ============================================================================
// IRIS — conduire un ordre donné : trancher, confirmer l'arrivée, relever
//
// Le serveur dit ce que ce compte peut faire de chaque ordre (`gestures`) ; ce
// composant ne montre que ces gestes-là, et rien si l'ordre n'en offre pas.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { unitOf } from "@/lib/engagements";
import type { MissionAct } from "@/lib/store/slices/missions";
import type { Mission, MissionGesture } from "@/lib/types";
import { DecideModal, OrderNoteModal } from "@/components/ordres/OrderModals";

const SHOWN = ["decide", "confirm_arrival", "relay", "cancel"] as const satisfies readonly MissionGesture[];

export function OrderGestures({ mission, only = SHOWN, className = "" }: { mission: Mission; only?: readonly (typeof SHOWN)[number][]; className?: string }) {
  const o = useModules().ordres;
  const unit = useArgos((s) => s.units.find((u) => u.id === unitOf(mission))?.nom) ?? unitOf(mission);
  const act = useArgos((s) => s.actOnMission);
  const showToast = useArgos((s) => s.showToast);
  const [open, setOpen] = useState<"decide" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const offered = only.filter((g) => mission.gestures.includes(g));
  if (offered.length === 0) return null;

  const send = async (gesture: MissionAct, done: string) => {
    setBusy(true);
    const res = await act(mission.id, gesture);
    setBusy(false);
    showToast(res.ok ? done : (res.message ?? o.failed));
  };
  const answer = offered.includes("relay") ? mission.nextAnswer : undefined;
  return (
    <span className={`flex flex-wrap items-center gap-2 ${className}`}>
      {offered.includes("decide") && (
        <button type="button" className="btn-danger cible-tactile whitespace-nowrap px-3 py-1.5 text-xs" aria-label={tpl(o.decide_named, { unit })} onClick={() => setOpen("decide")}>
          {o.decide}
        </button>
      )}
      {offered.includes("confirm_arrival") && (
        <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap px-3 py-1.5 text-xs" disabled={busy} aria-label={tpl(o.arrival_named, { unit })} onClick={() => void send({ act: "confirm_arrival" }, tpl(o.arrival_done, { unit }))}>
          <Icon path={UI_ICONS.check} size={13} strokeWidth={2.4} />
          {o.arrival}
        </button>
      )}
      {answer && (
        <button
          type="button"
          className="btn-secondaire cible-tactile whitespace-nowrap px-3 py-1.5 text-xs"
          disabled={busy}
          title={o.radio_why}
          aria-label={tpl(o.radio_named, { answer: o.radio[answer], unit })}
          onClick={() => void send({ act: "relay", step: answer }, tpl(o.radio_done, { answer: o.radio[answer], unit }))}
        >
          <Icon path={NAV_ICONS.comms} size={13} />
          {tpl(o.radio_button, { answer: o.radio[answer] })}
        </button>
      )}
      {offered.includes("cancel") && (
        <button type="button" className="btn-discret cible-tactile whitespace-nowrap px-3 py-1.5 text-xs" aria-label={tpl(o.relieve_named, { unit })} onClick={() => setOpen("cancel")}>
          {o.relieve}
        </button>
      )}
      {open === "decide" && <DecideModal mission={mission} onClose={() => setOpen(null)} />}
      {open === "cancel" && <OrderNoteModal mission={mission} gesture="cancel" onClose={() => setOpen(null)} />}
    </span>
  );
}
