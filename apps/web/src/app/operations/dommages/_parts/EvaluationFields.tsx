"use client";

// ============================================================================
// IRIS — les champs d'une évaluation : grade EMS-98, habitabilité, observation
//
// Communs à l'ouverture d'une fiche et à la réévaluation. Un grade 5
// (destruction) impose « inhabitable », comme le serveur.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { GRADES, type DamageGrade, type Habitability } from "@/lib/damage";
import { FIELD, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { GRADE_KEY, HAB } from "./tones";

/** Borne du serveur (`DAMAGE_LIMITS.noteChars`). */
export const NOTE_MAX = 500;

/** Ce que l'évaluateur a saisi ; `""` tant qu'un choix n'est pas fait. */
export interface EvaluationDraft {
  grade: DamageGrade | "";
  habitability: Habitability | "";
  note: string;
}

/** Ordre de lecture dans la liste : du plus léger au plus grave, comme les grades. */
const HAB_CHOICES: Habitability[] = ["ok", "restricted", "no"];

export function EvaluationFields({ id, value, onChange }: { id: string; value: EvaluationDraft; onChange: (v: EvaluationDraft) => void }) {
  const m = useModules();
  const c = m.conduite.damage;
  const detruit = value.grade === 5;

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-grade`} className={LABEL}>{c.grade_label}</label>
          <select
            id={`${id}-grade`}
            className={FIELD}
            value={value.grade}
            onChange={(e) => {
              const grade = Number(e.target.value) as DamageGrade;
              // Grade 5 : inhabitable d'office ; on ne garde pas un choix devenu impossible.
              onChange({ ...value, grade, habitability: grade === 5 ? "no" : value.habitability });
            }}
          >
            <option value="" disabled>—</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>{m.damage[GRADE_KEY[g]]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-hab`} className={LABEL}>{c.hab_label}</label>
          <select
            id={`${id}-hab`}
            className={FIELD}
            value={value.habitability}
            disabled={detruit}
            aria-describedby={detruit ? `${id}-hab-hint` : undefined}
            onChange={(e) => onChange({ ...value, habitability: e.target.value as Habitability })}
          >
            <option value="" disabled>—</option>
            {HAB_CHOICES.map((h) => (
              <option key={h} value={h}>{m.damage[HAB[h].key]}</option>
            ))}
          </select>
          {detruit && <p id={`${id}-hab-hint`} className={HINT}>{c.grade5_hint}</p>}
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-note`} className={LABEL}>{c.note_label}</label>
        <textarea
          id={`${id}-note`}
          rows={3}
          dir="auto"
          className={`${FIELD} resize-y leading-relaxed`}
          placeholder={c.note_ph}
          value={value.note}
          maxLength={NOTE_MAX}
          onChange={(e) => onChange({ ...value, note: e.target.value })}
        />
        {value.note.length > NOTE_MAX * 0.8 && (
          <p className={`${HINT} tabular-nums`}>{tpl(c.chars, { n: value.note.length, max: NOTE_MAX })}</p>
        )}
      </div>
    </>
  );
}

/** Le brouillon est complet (grade et habitabilité choisis, cohérents). */
export function draftReady(d: EvaluationDraft): d is EvaluationDraft & { grade: DamageGrade; habitability: Habitability } {
  return d.grade !== "" && d.habitability !== "" && (d.grade !== 5 || d.habitability === "no");
}
