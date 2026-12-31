"use client";

// ============================================================================
// IRIS — sortir un besoin de la file sans l'avoir servi
//
// Deux gestes, une fenêtre : retirer son propre besoin (doublon, couvert
// autrement, sans objet), ou refuser celui d'un autre. Le motif est
// obligatoire : l'historique le garde avec l'auteur et l'heure du serveur, et
// celui qui avait demandé le reçoit aussitôt.
// ============================================================================

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { NEED_LIMITS, type DispatchNeed } from "@/lib/data/dispatch";
import { failureText } from "./failure";
import { URGENCY_TONE } from "./NewNeedModal";

export function CancelNeedModal({ need, onClose }: { need: DispatchNeed | null; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.dispatch;
  const r = m.moyens.request;
  const me = useArgos((s) => s.sessionUser?.matricule);
  const cancelNeed = useArgos((s) => s.cancelNeed);
  const showToast = useArgos((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const motif = reason.trim();
  // Le besoin d'un autre : on lui refuse, il en est prévenu.
  const refus = need !== null && need.by !== me;

  const fermer = () => {
    setErreur(null);
    setReason("");
    onClose();
  };

  const annuler = async () => {
    if (!need) return;
    setBusy(true);
    setErreur(null);
    const res = await cancelNeed(need.id, motif);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, c));
      return;
    }
    showToast(tpl(refus ? r.refused : c.need_cancelled, { id: need.id }));
    setReason("");
    onClose();
  };

  if (!need) return null;
  return (
    <ComposerModal
      title={tpl(refus ? r.refuse_title : c.cancel_title, { id: need.id })}
      eyebrow={c.need_eyebrow}
      onClose={fermer}
      onSubmit={() => void annuler()}
      submitLabel={refus ? r.refuse : c.cancel_need}
      submitIcon={UI_ICONS.close}
      cancelLabel={c.keep_queue}
      danger
      busy={busy}
      error={erreur}
      checks={[{ key: "reason", label: refus ? r.refuse_reason : c.cancel_reason, ok: motif.length > 0 && motif.length <= NEED_LIMITS.note }]}
      previewHint={refus ? r.refuse_hint : c.cancel_hint}
      preview={
        <ComposerSummary
          code={need.id}
          title={need.label}
          marks={<Pill tone={URGENCY_TONE[need.urgency]} label={m.dispatch[`urg_${need.urgency}` as const]} />}
          facts={[
            { label: c.need_incident, value: need.incidentId },
            { label: m.common.author, value: <span dir="auto">{need.byName || need.by}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={refus ? r.refuse_reason : c.cancel_reason} hint={refus ? r.refuse_hint : c.cancel_hint} done={motif.length > 0}>
        <div>
          <textarea
            aria-label={refus ? r.refuse_reason : c.cancel_reason}
            dir="auto"
            className={COMPOSE_INPUT}
            rows={4}
            value={reason}
            maxLength={NEED_LIMITS.note}
            placeholder={refus ? r.refuse_reason_ph : c.cancel_reason_ph}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
          />
          <p className="mt-1 text-xs text-fg-3">{`${motif.length} / ${NEED_LIMITS.note}`}</p>
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
