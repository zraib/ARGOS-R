"use client";

// ============================================================================
// IRIS — inscrire un plan au registre
//
// Un plan déjà approuvé s'inscrit directement en vigueur : le registre reprend
// ce qui existe sur papier. L'identifiant, l'heure et l'auteur sont ceux du
// serveur.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Pill } from "@/components/ui/Pill";
import { ChoiceTiles, ComposerModal, ComposerStep } from "@/components/console";
import { EMPTY_DRAFT, INITIAL_STATUSES, bodyOf, draftReady, type InitialStatus, type PlanDraft } from "@/lib/plans";
import { PlanFields, PlanSheet, usePlanChecks } from "./PlanFields";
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
  const createPlan = useArgos((s) => s.createPlan);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState<PlanDraft>(EMPTY_DRAFT);
  const [status, setStatus] = useState<InitialStatus>("draft");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const checks = usePlanChecks(draft);
  const st = STATUS[status];

  const enregistrer = async () => {
    if (!draftReady(draft) || busy) return;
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
    <ComposerModal
      open={open}
      title={a.new_plan}
      eyebrow={m.fenetres.eb.plan}
      onClose={() => {
        setErreur(null);
        onClose();
      }}
      onSubmit={() => void enregistrer()}
      submitLabel={a.submit_new}
      busy={busy}
      error={erreur}
      checks={checks}
      preview={<PlanSheet value={draft} marks={<Pill tone={st.tone} label={m.plans[st.key]} size="sm" />} />}
    >
      <PlanFields value={draft} onChange={setDraft} types={types} zones={zones} last={false} />
      <ComposerStep index={4} last title={a.status_label} hint={a.status_hint} done>
        <ChoiceTiles<InitialStatus>
          compact
          hideLabel
          label={a.status_label}
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={INITIAL_STATUSES.map((s) => ({ value: s, title: m.plans[STATUS[s].key] }))}
          value={status}
          onChange={setStatus}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
