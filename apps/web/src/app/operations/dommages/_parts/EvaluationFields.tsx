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
import type { Tone } from "@/components/ui/Pill";
import { AreaField, ChoiceTiles, Delta, FieldNote, type Signal } from "@/components/console";
import { GRADE_KEY, GRADE_TONE, HAB } from "./tones";

/** Borne du serveur (`DAMAGE_LIMITS.noteChars`). */
const NOTE_MAX = 500;

/** Ce que l'évaluateur a saisi ; `""` tant qu'un choix n'est pas fait. */
export interface EvaluationDraft {
  grade: DamageGrade | "";
  habitability: Habitability | "";
  note: string;
}

/** Ordre de lecture : du plus léger au plus grave, comme les grades. */
const HAB_CHOICES: Habitability[] = ["ok", "restricted", "no"];
const SIGNALS: Partial<Record<Tone, Signal>> = { green: "ok", blue: "info", amber: "warn", red: "crit" };

export const evaluated = (d: EvaluationDraft) => d.grade !== "" && d.habitability !== "";

export function EvaluationFields({ value, onChange }: { value: EvaluationDraft; onChange: (v: EvaluationDraft) => void }) {
  const m = useModules();
  const c = m.conduite.damage;
  const detruit = value.grade === 5;
  return (
    <>
      <ChoiceTiles
        compact
        columns="grid-cols-1 sm:grid-cols-2"
        label={c.grade_label}
        tiles={GRADES.map((g) => ({ value: String(g), title: m.damage[GRADE_KEY[g]], signal: SIGNALS[GRADE_TONE[g]] }))}
        value={String(value.grade)}
        onChange={(v) => {
          const grade = Number(v) as DamageGrade;
          // Grade 5 : inhabitable d'office ; on ne garde pas un choix devenu impossible.
          onChange({ ...value, grade, habitability: grade === 5 ? "no" : value.habitability });
        }}
      />
      <div>
        <ChoiceTiles<Habitability>
          compact
          columns="grid-cols-1 min-[420px]:grid-cols-3"
          label={c.hab_label}
          tiles={(detruit ? (["no"] as const) : HAB_CHOICES).map((h) => ({ value: h, title: m.damage[HAB[h].key], signal: SIGNALS[HAB[h].tone] }))}
          value={value.habitability}
          onChange={(habitability) => onChange({ ...value, habitability })}
        />
        {detruit && <FieldNote>{c.grade5_hint}</FieldNote>}
      </div>
    </>
  );
}

/** Ce que l'évaluateur a vu de plus. */
export function EvaluationNote({ value, onChange }: { value: EvaluationDraft; onChange: (v: EvaluationDraft) => void }) {
  const c = useModules().conduite.damage;
  return (
    <AreaField
      hideLabel
      label={c.note_label}
      value={value.note}
      maxLength={NOTE_MAX}
      placeholder={c.note_ph}
      onChange={(note) => onChange({ ...value, note })}
      hint={value.note.length > NOTE_MAX * 0.8 ? <span className="tabular-nums">{tpl(c.chars, { n: value.note.length, max: NOTE_MAX })}</span> : undefined}
    />
  );
}

/** Ce que l'aperçu dit de l'évaluation saisie, ou de l'écart avec celle d'avant. */
export function useEvaluationFacts() {
  const m = useModules();
  const c = m.conduite.damage;
  const grade = (g: DamageGrade | "") => (g === "" ? "—" : m.damage[GRADE_KEY[g]]);
  const hab = (h: Habitability | "") => (h === "" ? "—" : m.damage[HAB[h].key]);
  return (d: Omit<EvaluationDraft, "note">, from?: Omit<EvaluationDraft, "note">) => [
    { label: c.grade_label, value: <Delta from={grade((from ?? d).grade)} to={grade(d.grade)} /> },
    { label: c.hab_label, value: <Delta from={hab((from ?? d).habitability)} to={hab(d.habitability)} /> },
  ];
}

/** Le brouillon est complet (grade et habitabilité choisis, cohérents). */
export function draftReady(d: EvaluationDraft): d is EvaluationDraft & { grade: DamageGrade; habitability: Habitability } {
  return d.grade !== "" && d.habitability !== "" && (d.grade !== 5 || d.habitability === "no");
}
