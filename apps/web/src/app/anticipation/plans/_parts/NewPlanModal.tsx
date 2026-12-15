"use client";

// ============================================================================
// IRIS — inscrire un plan au registre
//
// L'auteur et l'heure sont ceux du serveur : la fenêtre ne les demande pas.
// Un plan s'inscrit en brouillon, en révision, ou en vigueur s'il est déjà
// approuvé ; jamais expiré.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { EMPTY_DRAFT, INITIAL_STATUSES, bodyOf, draftReady, type InitialStatus, type PlanDraft } from "@/lib/plans";
import { FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { PlanFields } from "./PlanFields";
import { failureText } from "./failure";
import { STATUS } from "./tones";

export function NewPlanModal({
  open,
  onClose,
  types,
  zones,
}: {
  open: boolean;
  onClose: () => void;
  types: readonly string[];
  zones: readonly string[];
}) {
  const m = useModules();
  const a = m.anticipation.plans;
  const id = useId();
  const createPlan = useArgos((s) => s.createPlan);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);
  const [status, setStatus] = useState<InitialStatus>("draft");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const ok = draftReady(draft);

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setErreur(null);
    const { note, ...content } = bodyOf(draft);
    const r = await createPlan({ ...content, ...(note ? { note } : {}), status });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, a));
      return;
    }
    setDraft(EMPTY_DRAFT);
    setStatus("draft");
    showToast(a.created);
    onClose();
  };

  return (
    <Modal open={open} title={a.new_plan} onClose={fermer} size="md">
      <form className="flex flex-col gap-3" onSubmit={(e) => void enregistrer(e)} noValidate>
        <PlanFields id={id} value={draft} onChange={setDraft} types={types} zones={zones} autoFocus />
        <div>
          {/* Libellé visible ; le groupe porte le sien pour les lecteurs d'écran. */}
          <p aria-hidden className={LABEL}>{a.status_label}</p>
          <Segmented<InitialStatus>
            label={a.status_label}
            value={status}
            onChange={setStatus}
            options={INITIAL_STATUSES.map((s) => ({ value: s, label: m.plans[STATUS[s].key] }))}
          />
          <p className={HINT}>{a.status_hint}</p>
        </div>
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="mt-1 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {a.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {a.submit_new}
          </button>
        </div>
      </form>
    </Modal>
  );
}
