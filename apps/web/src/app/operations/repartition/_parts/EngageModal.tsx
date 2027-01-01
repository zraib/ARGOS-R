"use client";

// ============================================================================
// IRIS — engager une unité sur un incident, motif à l'appui
//
// Une unité des FAR ou une unité civile reçoit un ordre de son commandement.
// La Gendarmerie Royale garde le sien : on lui adresse une demande, qu'elle
// accepte ou refuse. Même boucle côté serveur ; la fenêtre dit lequel des deux
// on envoie.
// ============================================================================

import { useState } from "react";
import { ComposerModal, ComposerStep, COMPOSE_INPUT, DISPO_SIGNAL, Insignia, NodeCard, readinessSignal } from "@/components/console";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { corpsOf } from "@/lib/corps";
import { NEED_LIMITS } from "@/lib/data/dispatch";
import { dispoLabel } from "@/lib/helpers";
import type { Suggestion } from "@/lib/reco";
import { isRequested, sideOfUnit } from "@/lib/sides";
import { useDuration } from "./MovementParts";

export function EngageModal({
  suggestion,
  incidentId,
  leaving = [],
  need,
  defaultReason,
  onClose,
  onEngage,
}: {
  suggestion: Suggestion;
  incidentId: string;
  /** Les incidents que l'unité quitte pour celui-ci : elle n'en sert qu'un à la fois. */
  leaving?: readonly string[];
  /** Le besoin de la file que l'engagement solde. */
  need?: { id: string; label: string };
  defaultReason: string;
  onClose: () => void;
  onEngage: (reason: string) => void;
}) {
  const t = useDict();
  const m = useModules();
  const k = m.console;
  const r = m.moyens.request;
  const f = useFormat();
  const duree = useDuration();
  const incident = useArgos((s) => s.incidents.find((i) => i.id === incidentId));
  const [reason, setReason] = useState(defaultReason.slice(0, NEED_LIMITS.note));
  const u = suggestion.unit;
  const corps = corpsOf(u);
  const demande = isRequested(u);
  return (
    <ComposerModal
      title={demande ? r.ask_title : m.dispatch.confirm_engage}
      eyebrow={m.conduite.dispatch.engage_eyebrow}
      onClose={onClose}
      onSubmit={() => onEngage(reason.trim())}
      submitLabel={demande ? r.ask_confirm : m.dispatch.confirm}
      submitIcon={UI_ICONS.target}
      checks={[
        { key: "incident", label: m.conduite.dispatch.check_incident, ok: !!incidentId },
        { key: "reason", label: m.dispatch.reason, ok: reason.trim().length > 0 },
      ]}
      previewHint={demande ? r.ask_note : m.dispatch.audit_note}
      preview={
        <NodeCard
          id={u.id}
          title={u.nom}
          place={u.ville}
          side={sideOfUnit(u)}
          status={{ label: dispoLabel(u.dispo, t), signal: DISPO_SIGNAL[u.dispo] }}
          insignia={corps === "none" ? undefined : <Insignia size="xs" code={k.corps[corps].short} title={k.corps[corps].long} />}
          meter={{ label: k.opsnet.card_readiness, value: u.readiness, signal: readinessSignal(u.readiness), display: f.pct(u.readiness) }}
          stats={[
            { label: m.dispatch.eta, value: duree(suggestion.etaMin) },
            { label: k.opsnet.stat_eff, value: f.n(u.eff) },
            { label: m.conduite.dispatch.able, value: `${f.n(suggestion.capMatched)}/${f.n(suggestion.capRequired)}` },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={m.conduite.dispatch.engage_where} done={!!incidentId}>
        <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5">
          <p className="font-mono text-[11px] text-fg-3">{incidentId}</p>
          <p dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{incident?.titre}</p>
          {need && (
            <p dir="auto" className="mt-1 text-xs text-fg-2 [text-align:match-parent]">
              <span className="font-mono text-fg-3">{need.id}</span> · {need.label}
            </p>
          )}
        </div>
        {leaving.length > 0 && (
          <p className="flex items-start gap-1.5 text-xs leading-snug text-amber-800 dark:text-amber-300">
            <Icon path={UI_ICONS.alert} size={13} className="mt-0.5 shrink-0" />
            {tpl(m.ordres.take_note, { from: leaving.join(", "), to: incidentId })}
          </p>
        )}
        {demande && <p className="text-xs leading-snug text-fg-2">{r.ask_note}</p>}
      </ComposerStep>
      <ComposerStep index={2} last title={m.dispatch.reason} hint={tpl(m.conduite.dispatch.engage_reason_hint, { unit: u.nom })} done={reason.trim().length > 0}>
        <textarea
          aria-label={m.dispatch.reason}
          dir="auto"
          className={COMPOSE_INPUT}
          rows={4}
          maxLength={NEED_LIMITS.note}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={m.dispatch.reason_ph}
          autoFocus
        />
      </ComposerStep>
    </ComposerModal>
  );
}
