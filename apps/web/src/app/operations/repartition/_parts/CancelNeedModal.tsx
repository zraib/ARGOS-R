"use client";

// ============================================================================
// IRIS — annuler un besoin de la file
//
// Le besoin quitte la file sans engagement (doublon, couvert autrement, sans
// objet). Le motif est obligatoire : l'historique du besoin le garde, avec
// l'auteur et l'heure du serveur.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { NEED_LIMITS, type DispatchNeed } from "@/lib/data/dispatch";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { failureText } from "./failure";

export function CancelNeedModal({ need, onClose }: { need: DispatchNeed | null; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.dispatch;
  const uid = useId();
  const cancelNeed = useArgos((s) => s.cancelNeed);
  const showToast = useArgos((s) => s.showToast);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const motif = reason.trim();
  const ok = motif.length > 0 && motif.length <= NEED_LIMITS.note;

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    setReason("");
    onClose();
  };

  const annuler = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!need || !ok || busy) return;
    setBusy(true);
    setErreur(null);
    const r = await cancelNeed(need.id, motif);
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    showToast(tpl(c.need_cancelled, { id: need.id }));
    setReason("");
    onClose();
  };

  return (
    <Modal open={need !== null} title={need ? tpl(c.cancel_title, { id: need.id }) : ""} onClose={fermer} size="sm">
      {need && (
        <form className="flex flex-col gap-4" onSubmit={(e) => void annuler(e)} noValidate>
          <div className="rounded-xl border border-line bg-surface-2 p-3">
            <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{need.label}</div>
            <div className="mt-1 font-mono text-xs text-fg-2">{need.incidentId}</div>
          </div>
          <p className="text-xs text-fg-3">{c.cancel_hint}</p>
          <div>
            <label htmlFor={`${uid}-reason`} className={LABEL}>{c.cancel_reason}</label>
            {/* 16 px sur mobile : sous ce seuil iOS zoome au focus et décale la page. */}
            <textarea
              id={`${uid}-reason`}
              dir="auto"
              className={FIELD}
              rows={3}
              value={reason}
              maxLength={NEED_LIMITS.note}
              placeholder={c.cancel_reason_ph}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
            <p className={HINT}>{`${motif.length} / ${NEED_LIMITS.note}`}</p>
          </div>
          {erreur && <FieldError>{erreur}</FieldError>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
              {c.keep_queue}
            </button>
            <button type="submit" className="btn-danger text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>
              {c.cancel_need}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
