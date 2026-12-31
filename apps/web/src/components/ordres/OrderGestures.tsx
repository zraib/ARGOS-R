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
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { unitOf } from "@/lib/engagements";
import type { Mission, MissionGesture } from "@/lib/types";
import { DecideModal, OrderNoteModal } from "@/components/ordres/OrderModals";

const SHOWN = ["decide", "confirm_arrival", "cancel"] as const satisfies readonly MissionGesture[];

export function OrderGestures({ mission, only = SHOWN, className = "" }: { mission: Mission; only?: readonly (typeof SHOWN)[number][]; className?: string }) {
  const o = useModules().ordres;
  const unit = useArgos((s) => s.units.find((u) => u.id === unitOf(mission))?.nom) ?? unitOf(mission);
  const act = useArgos((s) => s.actOnMission);
  const showToast = useArgos((s) => s.showToast);
  const [open, setOpen] = useState<"decide" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const offered = only.filter((g) => mission.gestures.includes(g));
  if (offered.length === 0) return null;

  const confirmArrival = async () => {
    setBusy(true);
    const res = await act(mission.id, { act: "confirm_arrival" });
    setBusy(false);
    showToast(res.ok ? tpl(o.arrival_done, { unit }) : (res.message ?? o.failed));
  };
  return (
    <span className={`flex flex-wrap items-center gap-2 ${className}`}>
      {offered.includes("decide") && (
        <button type="button" className="btn-danger cible-tactile px-3 py-1.5 text-xs" aria-label={tpl(o.decide_named, { unit })} onClick={() => setOpen("decide")}>
          {o.decide}
        </button>
      )}
      {offered.includes("confirm_arrival") && (
        <button type="button" className="btn-secondaire cible-tactile px-3 py-1.5 text-xs" disabled={busy} aria-label={tpl(o.arrival_named, { unit })} onClick={() => void confirmArrival()}>
          <Icon path={UI_ICONS.check} size={13} strokeWidth={2.4} />
          {o.arrival}
        </button>
      )}
      {offered.includes("cancel") && (
        <button type="button" className="btn-discret cible-tactile px-3 py-1.5 text-xs" aria-label={tpl(o.relieve_named, { unit })} onClick={() => setOpen("cancel")}>
          {o.relieve}
        </button>
      )}
      {open === "decide" && <DecideModal mission={mission} onClose={() => setOpen(null)} />}
      {open === "cancel" && <OrderNoteModal mission={mission} gesture="cancel" onClose={() => setOpen(null)} />}
    </span>
  );
}
