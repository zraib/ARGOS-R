"use client";

// ============================================================================
// IRIS — inscrire un scénario au registre
//
// Un scénario s'inscrit en brouillon : l'hypothèse est posée, le modèle
// tournera ensuite. L'identifiant (SIM-xxx), l'heure et l'auteur sont ceux du
// serveur. Ouverte depuis une case de la matrice, la fenêtre connaît déjà
// l'aléa et la région ; ouverte depuis un modèle qui vient de tourner, elle
// connaît aussi ses paramètres et le lieu qu'il propose, et rend la main au
// modèle une fois la fiche inscrite pour qu'il y enregistre son résultat ;
// ouverte depuis l'épreuve des moyens, elle connaît la région et le bilan.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Pill } from "@/components/ui/Pill";
import { ComposerModal } from "@/components/console";
import { failureText } from "@/components/scenarios/failure";
import { STATUS_TONE, useScenarioWords } from "@/components/scenarios/words";
import { bodyOf, draftFor, type ScenarioHazard, type ScenarioParams, type ScenarioPlaceDraft, type ScenarioToll } from "@/lib/scenarios";
import { ScenarioFields, ScenarioSheet, useScenarioChecks } from "./ScenarioFields";

export function NewScenarioModal({
  start,
  onClose,
  onCreated,
}: {
  /** D'où l'on part : l'aléa d'une case de la matrice et la région qu'elle vise, l'hypothèse qu'un modèle vient de jouer, ou le bilan qu'une épreuve vient de poser. */
  start: { hazard?: ScenarioHazard; region?: string; params?: ScenarioParams; name?: string; place?: ScenarioPlaceDraft; toll?: ScenarioToll };
  onClose: () => void;
  /** La fiche est inscrite : ce qu'il reste à y porter (le résultat d'un calcul). Dit alors lui-même ce qui s'est passé. */
  onCreated?: (id: string) => void | Promise<void>;
}) {
  const m = useModules();
  const d = m.simu.scen;
  const w = useScenarioWords();
  const createScenario = useArgos((s) => s.createScenario);
  const showToast = useArgos((s) => s.showToast);
  const [draft, setDraft] = useState(() => {
    const base = draftFor(start.hazard ?? "quake");
    return {
      ...base,
      ...(start.name ? { name: start.name } : {}),
      ...(start.params ? { params: start.params } : {}),
      ...(start.region ? { place: { ...base.place, region: start.region } } : {}),
      ...(start.place ? { place: start.place } : {}),
      ...(start.toll ? { toll: start.toll } : {}),
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = useScenarioChecks(draft);

  const submit = async () => {
    if (busy || checks.some((c) => !c.ok)) return;
    setBusy(true);
    setError(null);
    const known = new Set(useArgos.getState().scenariosRegister?.scenarios.map((s) => s.id));
    const r = await createScenario(bodyOf(draft));
    if (!r.ok) {
      setBusy(false);
      return setError(failureText(r, d));
    }
    // La fiche qui vient d'entrer au registre : celle qu'il ne connaissait pas.
    const created = useArgos.getState().scenariosRegister?.scenarios.find((s) => !known.has(s.id))?.id;
    if (created && onCreated) await onCreated(created);
    else showToast(d.created);
    setBusy(false);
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
