"use client";

// ============================================================================
// IRIS — ouvrir une fiche d'évaluation
//
// L'évaluateur et l'heure sont ceux du serveur : la fenêtre ne les demande pas.
// Les lieux et types de bâtiment déjà relevés sont proposés à la saisie.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { ComposerModal, ComposerStep, ComposerSummary, TextField } from "@/components/console";
import type { DamageAssessment } from "@/lib/damage";
import { EvaluationFields, EvaluationNote, draftReady, evaluated, useEvaluationFacts, type EvaluationDraft } from "./EvaluationFields";
import { failureText } from "./failure";

/** Bornes du serveur (`DAMAGE_LIMITS`). */
const BUILDING_MAX = 120;
const ZONE_MAX = 120;

const EMPTY: EvaluationDraft = { grade: "", habitability: "", note: "" };

/** Valeurs distinctes, dans l'ordre alphabétique de la langue. */
function distinct(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function NewAssessmentModal({ open, onClose, known }: { open: boolean; onClose: () => void; known: DamageAssessment[] }) {
  const m = useModules();
  const c = m.conduite.damage;
  const id = useId();
  const facts = useEvaluationFacts();
  const recordDamage = useArgos((s) => s.recordDamage);
  const showToast = useArgos((s) => s.showToast);
  const [building, setBuilding] = useState("");
  const [zone, setZone] = useState("");
  const [draft, setDraft] = useState<EvaluationDraft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const buildings = useMemo(() => distinct(known.map((d) => d.building)), [known]);
  const zones = useMemo(() => distinct(known.map((d) => d.zone)), [known]);
  const ok = !!(building.trim() && zone.trim()) && draftReady(draft);

  const enregistrer = async () => {
    if (!ok || busy || !draftReady(draft)) return;
    setBusy(true);
    setErreur(null);
    const r = await recordDamage({
      building: building.trim(),
      zone: zone.trim(),
      grade: draft.grade,
      habitability: draft.habitability,
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    // Le lieu reste : un agent relève souvent plusieurs bâtiments d'un même douar.
    setBuilding("");
    setDraft(EMPTY);
    showToast(c.recorded);
    onClose();
  };

  const placed = !!(building.trim() && zone.trim());
  return (
    <ComposerModal
      open={open}
      title={c.new_assessment}
      eyebrow={m.fenetres.eb.damage}
      onClose={() => { setErreur(null); onClose(); }}
      onSubmit={() => void enregistrer()}
      submitLabel={c.submit_new}
      busy={busy}
      error={erreur}
      checks={[
        { key: "place", label: m.fenetres.ck.building, ok: placed },
        { key: "grade", label: m.fenetres.ck.evaluated, ok: evaluated(draft) },
      ]}
      preview={<ComposerSummary title={building.trim() || c.building_label} facts={[{ label: c.zone_label, value: <span dir="auto">{zone.trim() || "—"}</span> }, ...facts(draft)]} />}
    >
      <ComposerStep index={1} title={m.fenetres.step.building} hint={m.fenetres.hint.building} done={placed}>
        <TextField label={c.building_label} list={`${id}-batiments`} value={building} maxLength={BUILDING_MAX} placeholder={c.building_ph} onChange={setBuilding} />
        <datalist id={`${id}-batiments`}>
          {buildings.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <TextField label={c.zone_label} list={`${id}-lieux`} value={zone} maxLength={ZONE_MAX} placeholder={c.zone_ph} onChange={setZone} />
        <datalist id={`${id}-lieux`}>
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </ComposerStep>
      <ComposerStep index={2} title={m.fenetres.step.evaluation} done={evaluated(draft)}>
        <EvaluationFields value={draft} onChange={setDraft} />
      </ComposerStep>
      <ComposerStep index={3} last title={m.fenetres.step.observation} optional={m.console.compose.optional} done={!!draft.note.trim()}>
        <EvaluationNote value={draft} onChange={setDraft} />
      </ComposerStep>
    </ComposerModal>
  );
}
