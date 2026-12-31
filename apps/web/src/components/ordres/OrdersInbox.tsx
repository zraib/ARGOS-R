"use client";

// ============================================================================
// IRIS — « Ordres reçus » : le côté terrain de la boucle fermée (ADR 0007, 0046)
//
// L'unité accuse réception, franchit ses jalons, termine. Un ordre militaire ne
// se refuse pas : elle signale un empêchement et attend la décision de celui qui
// l'a affectée. Une unité civile ou de gendarmerie, à qui l'on demande, refuse.
//
// Les gestes viennent du serveur (`gestures`) ; les jalons sont offerts dans
// l'ordre, un seul à la fois. Le panneau ne s'affiche que s'il y a un ordre :
// vide en permanence, il apprendrait à ne plus le regarder.
// ============================================================================

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { ageLabel } from "@/components/incidents/incidentView";
import { OrderNews } from "@/components/ordres/OrderNews";
import { OrderNoteModal, type OrderNote } from "@/components/ordres/OrderModals";
import { pendingImpediment, saidOf, unitOf } from "@/lib/engagements";
import type { Role } from "@/lib/roles";
import type { MissionAct } from "@/lib/store/slices/missions";
import type { Mission, MissionMilestoneKey, MissionState } from "@/lib/types";

/** L'ordre des jalons : seul le suivant est proposé. */
const MILESTONES: readonly MissionMilestoneKey[] = ["en_route", "on_site", "handover"];

/** La couleur dit l'urgence du geste attendu. */
const STATE_TONE: Record<MissionState, Tone> = { issued: "amber", accepted: "blue", in_progress: "blue", declined: "red", completed: "gray", cancelled: "gray" };

function OrderCard({ mission }: { mission: Mission }) {
  const t = useDict();
  const m = useModules();
  const o = m.ordres;
  const age = m.operations.age;
  const act = useArgos((s) => s.actOnMission);
  const busy = useArgos((s) => s.missionBusy);
  const showToast = useArgos((s) => s.showToast);
  const unit = useArgos((s) => s.units.find((u) => u.id === unitOf(mission))?.nom);
  const [note, setNote] = useState<OrderNote | null>(null);
  const can = (g: Mission["gestures"][number]) => mission.gestures.includes(g);
  const state: Record<MissionState, string> = {
    issued: t.ms_state_issued,
    accepted: t.ms_state_accepted,
    in_progress: t.ms_state_progress,
    declined: t.ms_state_declined,
    completed: t.ms_state_completed,
    cancelled: t.ms_state_cancelled,
  };
  const milestone: Record<MissionMilestoneKey, string> = { en_route: t.ms_en_route, on_site: t.ms_on_site, handover: t.ms_handover };
  const reached = new Set(mission.milestones.map((x) => x.key));
  const next = MILESTONES.find((k) => !reached.has(k));
  const request = can("decline");
  const issued = new Date(mission.issuedAt);
  const since = Number.isNaN(issued.getTime()) ? null : ageLabel(issued, Math.max(Date.now(), issued.getTime()), age);
  const { payload } = mission;
  const task = payload.kind === "task" ? [payload.zone, payload.note].filter(Boolean).join(" · ") : "";
  const send = async (gesture: MissionAct) => {
    const res = await act(mission.id, gesture);
    if (!res.ok) showToast(res.message ?? o.failed);
  };

  return (
    <li className="carte flex flex-col gap-2.5 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="surtitre">{request ? o.kind.request : payload.kind === "task" ? o.kind.task : o.kind.order}</p>
          <p dir="auto" className="mt-0.5 break-words text-sm font-semibold text-fg [text-align:match-parent]">{saidOf(mission.label, unit)}</p>
          {task && <p dir="auto" className="mt-0.5 break-words text-xs text-fg-2 [text-align:match-parent]">{task}</p>}
        </div>
        <Pill tone={STATE_TONE[mission.state]} label={state[mission.state]} />
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-3">
        <span dir="ltr" className="font-mono">{mission.id} · {mission.incidentId}</span>
        <span>{tpl(o.from, { name: m.roles[mission.from.role as Role] ?? mission.from.role })}</span>
        {since && <span className="tabular-nums">{tpl(age.since, { age: since })}</span>}
      </p>
      {mission.milestones.length > 0 && (
        <p className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
          <Icon path={UI_ICONS.check} size={12} strokeWidth={2.5} />
          {mission.milestones.map((x) => milestone[x.key]).join(" · ")}
        </p>
      )}
      <OrderNews mission={mission} />
      {pendingImpediment(mission) && <p className="text-xs text-fg-3">{o.waiting_mine}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {can("accept") && (
          <button type="button" className="btn-primaire cible-tactile text-xs" disabled={busy} onClick={() => void send({ act: "accept" })}>
            <Icon path={UI_ICONS.check} size={13} strokeWidth={2.5} />
            {request ? o.accept_request : o.accept}
          </button>
        )}
        {can("milestone") && next && (
          <button type="button" className="btn-primaire cible-tactile text-xs" disabled={busy} onClick={() => void send({ act: "milestone", key: next })}>
            {milestone[next]}
          </button>
        )}
        {can("complete") && (
          <button type="button" className="btn-secondaire cible-tactile text-xs" disabled={busy} onClick={() => void send({ act: "complete" })}>
            {t.ms_complete}
          </button>
        )}
        {(["impede", "decline"] as const).filter(can).map((g) => (
          <button key={g} type="button" className="btn-discret cible-tactile text-xs" disabled={busy} onClick={() => setNote(g)}>
            {o[g]}
          </button>
        ))}
      </div>
      {note && <OrderNoteModal mission={mission} gesture={note} onClose={() => setNote(null)} />}
    </li>
  );
}

export function OrdersInbox() {
  const o = useModules().ordres;
  const inbox = useArgos((s) => s.missionInbox);
  if (inbox.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="ordres-recus">
      <h2 id="ordres-recus" className="flex items-center gap-2 text-sm font-semibold text-fg">
        <Icon path={NAV_ICONS.res} size={15} className="text-fg-3" />
        {o.inbox}
        <span className="rounded-full bg-accent-fill px-2 py-0.5 text-[11px] font-bold tabular-nums text-accent-on">{inbox.length}</span>
      </h2>
      <ul className={`grid gap-2 ${inbox.length > 1 ? "md:grid-cols-2" : ""}`}>
        {inbox.map((m) => (
          <OrderCard key={m.id} mission={m} />
        ))}
      </ul>
    </section>
  );
}
