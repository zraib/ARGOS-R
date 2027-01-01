"use client";

// ============================================================================
// IRIS — inscrire un plan au registre
//
// Un plan déjà approuvé s'inscrit directement en vigueur : le registre reprend
// ce qui existe sur papier. Ouverte depuis un manque de la veille, la fenêtre
// connaît déjà l'aléa et la région. L'identifiant, l'heure et l'auteur sont
// ceux du serveur.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Pill } from "@/components/ui/Pill";
import { ChoiceTiles, ComposerModal, ComposerStep } from "@/components/console";
import { failureText } from "@/components/plans/failure";
import { STATUS_TONE, usePlanWords } from "@/components/plans/words";
import { EMPTY_DRAFT, INITIAL_STATUSES, bodyOf, type InitialStatus, type PlanDraft } from "@/lib/plans";
import { PlanFields, PlanSheet, usePlanChecks } from "./PlanFields";

export function NewPlanModal({ start, onClose }: { start: Partial<PlanDraft>; onClose: () => void }) {
  const m = useModules();
  const a = m.anticipation.plans;
  const w = usePlanWords();
  const createPlan = useArgos((s) => s.createPlan);
  const showToast = useArgos((s) => s.showToast);
  // Mettre en vigueur n'est pas rédiger : la fonction qui ne fait que rédiger n'en a pas le choix.
  const enforces = useArgos((s) => s.plansRegister?.canEnforce === true);
  const [draft, setDraft] = useState<PlanDraft>({ ...EMPTY_DRAFT, ...start });
  const [status, setStatus] = useState<InitialStatus>("draft");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = bodyOf(draft);
  const checks = [...usePlanChecks(draft), ...(status === "active" ? [{ key: "force", label: a.status_block, ok: body.actions.length > 0 && (body.national || body.regions.length > 0) }] : [])];

  const submit = async () => {
    if (busy || checks.some((c) => !c.ok)) return;
    setBusy(true);
    setError(null);
    const r = await createPlan({ ...body, status });
    setBusy(false);
    if (!r.ok) return setError(failureText(r, a));
    showToast(a.created);
    onClose();
  };

  return (
    <ComposerModal
      title={a.new_plan}
      eyebrow={m.fenetres.eb.plan}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={a.submit_new}
      busy={busy}
      error={error}
      checks={checks}
      preview={<PlanSheet value={draft} marks={<Pill tone={STATUS_TONE[status]} label={w.status(status)} size="sm" />} />}
    >
      <PlanFields value={draft} onChange={setDraft} last={false} />
      <ComposerStep index={5} last title={a.status_label} hint={enforces ? a.status_hint : undefined} done>
        <ChoiceTiles<InitialStatus>
          compact
          hideLabel
          label={a.status_label}
          columns={enforces ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}
          tiles={INITIAL_STATUSES.filter((s) => enforces || s !== "active").map((s) => ({ value: s, title: w.status(s) }))}
          value={status}
          onChange={setStatus}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
