"use client";

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { ageLabel } from "@/components/incidents/incidentView";
import type { Mission, MissionMilestoneKey, MissionState } from "@/lib/types";

// ============================================================================
// « Ordres reçus » — le côté terrain de la boucle fermée (ADR 0007, lot P1-b)
//
// C'est la moitié qui manquait : le répartiteur engageait une unité, et
// l'unité n'avait AUCUN écran pour l'accuser. Ce panneau ferme la boucle —
// accuser, refuser avec motif, jalonner, clore.
//
// Deux principes de conception :
//
//  • le MOTIF de refus est bloquant dans l'UI comme il l'est dans le domaine.
//    Un refus sans motif ne dit pas s'il faut réengager ailleurs, escalader ou
//    attendre : l'API le rejette (400), l'écran ne le propose donc même pas ;
//
//  • les jalons sont OFFERTS DANS L'ORDRE. On ne montre pas « sur zone » à
//    quelqu'un qui n'a pas déclaré « en route » — l'API refuserait, et une
//    action visible qui échoue est pire qu'une action absente.
//
// Voir docs/08-workflow-operationnel.md.
// ============================================================================

/** Ordre des jalons — sert aussi à ne proposer que le suivant. */
const MILESTONE_ORDER: MissionMilestoneKey[] = ["en_route", "on_site", "handover"];

/** Pastille d'état : la couleur dit l'urgence du geste attendu. */
const STATE_TONE: Record<MissionState, Tone> = {
  issued: "amber",
  accepted: "blue",
  in_progress: "green",
  declined: "red",
  completed: "gray",
  cancelled: "gray",
};

function StateChip({ state }: { state: MissionState }) {
  const t = useDict();
  const label: Record<MissionState, string> = {
    issued: t.ms_state_issued,
    accepted: t.ms_state_accepted,
    in_progress: t.ms_state_progress,
    declined: t.ms_state_declined,
    completed: t.ms_state_completed,
    cancelled: t.ms_state_cancelled,
  };
  return <Pill tone={STATE_TONE[state]} label={label[state]} />;
}

function MissionRow({ m }: { m: Mission }) {
  const t = useDict();
  const age = useModules().operations.age;
  const act = useArgos((s) => s.actOnMission);
  const busy = useArgos((s) => s.missionBusy);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");

  const done = new Set(m.milestones.map((x) => x.key));
  // Seul le PROCHAIN jalon est proposé : l'API refuse les sauts, et une action
  // visible qui échoue est pire qu'une action absente.
  const nextMilestone = MILESTONE_ORDER.find((k) => !done.has(k));
  const milestoneLabel: Record<MissionMilestoneKey, string> = {
    en_route: t.ms_en_route,
    on_site: t.ms_on_site,
    handover: t.ms_handover,
  };
  // Âge de la boucle, en clair. Un ordre émis qui vieillit est un signal.
  const emis = new Date(m.issuedAt);
  const depuis = Number.isNaN(emis.getTime()) ? null : ageLabel(emis, Math.max(Date.now(), emis.getTime()), age);

  return (
    <li className="carte flex flex-col gap-2.5 p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[11px] text-fg-3">{m.id}</div>
          <div className="break-words text-sm font-semibold text-fg">{m.label}</div>
        </div>
        <StateChip state={m.state} />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-2">
        <span className="font-mono">{m.incidentId}</span>
        {depuis && <span className="tabular-nums">{tpl(age.since, { age: depuis })}</span>}
        {m.milestones.length > 0 && (
          <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
            <Icon path={UI_ICONS.check} size={12} strokeWidth={2.5} />
            {m.milestones.map((x) => milestoneLabel[x.key]).join(" · ")}
          </span>
        )}
      </div>

      {/* Saisie du motif — le refus n'est armé qu'une fois le motif écrit. */}
      {declining ? (
        <div className="flex flex-col gap-2">
          <label className="text-xs font-semibold text-fg-2" htmlFor={`r-${m.id}`}>
            {t.ms_decline_reason}
          </label>
          <input
            id={`r-${m.id}`}
            className="input-champ text-base md:text-sm"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-describedby={`r-${m.id}-aide`}
            autoFocus
          />
          <p id={`r-${m.id}-aide`} className="text-xs text-fg-3">{t.ms_reason_required}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-danger cible-tactile text-xs"
              disabled={busy || reason.trim().length === 0}
              onClick={async () => {
                if (await act(m.id, "decline", reason.trim())) setDeclining(false);
              }}
            >
              {t.ms_decline}
            </button>
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setDeclining(false)}>
              {t.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {m.state === "issued" && (
            <>
              <button type="button" className="btn-secondaire cible-tactile text-xs" disabled={busy} onClick={() => act(m.id, "accept")}>
                <Icon path={UI_ICONS.check} size={13} strokeWidth={2.5} /> {t.ms_accept}
              </button>
              <button type="button" className="btn-discret cible-tactile text-xs" disabled={busy} onClick={() => setDeclining(true)}>
                {t.ms_decline}
              </button>
            </>
          )}
          {(m.state === "accepted" || m.state === "in_progress") && (
            <>
              {nextMilestone && (
                <button
                  type="button"
                  className="btn-secondaire cible-tactile text-xs"
                  disabled={busy}
                  onClick={() => act(m.id, "milestone", nextMilestone)}
                >
                  {milestoneLabel[nextMilestone]}
                </button>
              )}
              <button type="button" className="btn-discret cible-tactile text-xs" disabled={busy} onClick={() => act(m.id, "complete")}>
                {t.ms_complete}
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Bannière « Ordres reçus ». Ne s'affiche QUE s'il y a quelque chose à faire :
 * un panneau vide en permanence apprend à l'opérateur à ne plus le regarder.
 */
export function OrdersInbox() {
  const t = useDict();
  const inbox = useArgos((s) => s.missionInbox);
  if (inbox.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Icon path={UI_ICONS.shield} size={15} className="text-fg-3" />
        <h2 className="text-sm font-semibold text-fg">{t.ms_inbox}</h2>
        <span className="rounded-full bg-accent-fill px-2 py-0.5 text-[11px] font-bold tabular-nums text-accent-on">{inbox.length}</span>
      </div>
      <ul className="grid gap-2 md:grid-cols-2">
        {inbox.map((m) => (
          <MissionRow key={m.id} m={m} />
        ))}
      </ul>
    </section>
  );
}
