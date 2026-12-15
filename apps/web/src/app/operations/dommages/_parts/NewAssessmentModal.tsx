"use client";

// ============================================================================
// IRIS — ouvrir une fiche d'évaluation
//
// L'évaluateur et l'heure sont ceux du serveur : la fenêtre ne les demande pas.
// Les lieux et types de bâtiment déjà relevés sont proposés à la saisie.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { DamageAssessment } from "@/lib/damage";
import { FIELD, FieldError, LABEL } from "@/app/administration/_parts/AdminUI";
import { EvaluationFields, draftReady, type EvaluationDraft } from "./EvaluationFields";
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
  const t = useDict();
  const id = useId();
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

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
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

  return (
    <Modal open={open} title={c.new_assessment} onClose={fermer} size="sm">
      <form className="flex flex-col gap-3" onSubmit={(e) => void enregistrer(e)} noValidate>
        <div>
          <label htmlFor={`${id}-batiment`} className={LABEL}>{c.building_label}</label>
          <input
            id={`${id}-batiment`}
            dir="auto"
            className={FIELD}
            list={`${id}-batiments`}
            value={building}
            maxLength={BUILDING_MAX}
            placeholder={c.building_ph}
            onChange={(e) => setBuilding(e.target.value)}
            autoFocus
          />
          <datalist id={`${id}-batiments`}>
            {buildings.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor={`${id}-lieu`} className={LABEL}>{c.zone_label}</label>
          <input
            id={`${id}-lieu`}
            dir="auto"
            className={FIELD}
            list={`${id}-lieux`}
            value={zone}
            maxLength={ZONE_MAX}
            placeholder={c.zone_ph}
            onChange={(e) => setZone(e.target.value)}
          />
          <datalist id={`${id}-lieux`}>
            {zones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </div>
        <EvaluationFields id={id} value={draft} onChange={setDraft} />
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="mt-1 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {c.submit_new}
          </button>
        </div>
      </form>
    </Modal>
  );
}
