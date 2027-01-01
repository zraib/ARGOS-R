"use client";

// ============================================================================
// IRIS — inscrire un scénario au registre
//
// Un scénario s'inscrit en brouillon : l'hypothèse est posée, le modèle
// tournera ensuite. L'identifiant (SIM-xxx), l'heure et l'auteur sont ceux du
// serveur. Ouverte depuis une case de la matrice, la fenêtre connaît déjà
// l'aléa et la région.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Pill } from "@/components/ui/Pill";
import { ComposerModal } from "@/components/console";
import { failureText } from "@/components/scenarios/failure";
import { STATUS_TONE, useScenarioWords } from "@/components/scenarios/words";
import { bodyOf, draftFor, type ScenarioHazard } from "@/lib/scenarios";
import { ScenarioFields, ScenarioSheet, useScenarioChecks } from "./ScenarioFields";

export function NewScenarioModal({ start, onClose }: { /** D'où l'on part : l'aléa d'une case de la matrice, et la région qu'elle vise. */ start: { hazard?: ScenarioHazard; region?: string }; onClose: () => void }) {
  const m = useModules();
  const d = m.simu.scen;
  const w = useScenarioWords();
  const createScenario = useArgos((s) => s.createScenario);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState(() => {
    const base = draftFor(start.hazard ?? "quake");
    return start.region ? { ...base, place: { ...base.place, region: start.region } } : base;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = useScenarioChecks(draft);

  const submit = async () => {
    if (busy || checks.some((c) => !c.ok)) return;
    setBusy(true);
    setError(null);
    const r = await createScenario(bodyOf(draft));
    setBusy(false);
    if (!r.ok) return setError(failureText(r, d));
    showToast(d.created);
    onClose();
  };

  return (
    <ComposerModal
      title={d.new}
      eyebrow={m.fenetres.eb.scenario}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={d.submit_new}
      busy={busy}
      error={error}
      checks={checks}
      preview={<ScenarioSheet value={draft} marks={<Pill tone={STATUS_TONE.draft} label={w.status("draft")} size="sm" />} />}
    >
      <ScenarioFields value={draft} onChange={setDraft} />
    </ComposerModal>
  );
}
