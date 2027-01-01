"use client";

// ============================================================================
// IRIS — les champs d'une évaluation : grade EMS-98, état, personnes sans abri,
// observation
//
// Communs à l'ouverture d'une fiche et à la réévaluation. Un grade 5
// (destruction) impose l'état le plus grave, comme le serveur ; personne n'est
// à reloger là où l'on peut rester.
// ============================================================================

import { AreaField, ChoiceTiles, Delta, FieldNote, Stepper } from "@/components/console";
import { DAMAGE_LIMITS, GRADES, lodges, type DamageGrade, type DamageKind, type Habitability } from "@/lib/damage";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { GRADE_TONE, SIGNAL_OF, STATE_TONE, useDamageWords } from "./words";

/** Ce que l'évaluateur a saisi ; `""` tant qu'un choix n'est pas fait. */
export interface EvaluationDraft {
  grade: DamageGrade | "";
  habitability: Habitability | "";
  displaced: number;
  note: string;
}

export const EMPTY_EVALUATION: EvaluationDraft = { grade: "", habitability: "", displaced: 0, note: "" };

/** Ordre de lecture : du plus léger au plus grave, comme les grades. */
const STATES: Habitability[] = ["ok", "restricted", "no"];

/** Ceux qui y vivaient ne se demandent que là où l'on vivait, et où l'on ne peut plus rester. */
const asksPeople = (kind: DamageKind, d: Pick<EvaluationDraft, "habitability">) => lodges(kind) && (d.habitability === "no" || d.habitability === "restricted");

export function EvaluationFields({ kind, value, onChange }: { kind: DamageKind; value: EvaluationDraft; onChange: (v: EvaluationDraft) => void }) {
  const w = useDamageWords();
  const { c } = w;
  const destroyed = value.grade === 5;
  return (
    <>
      <ChoiceTiles
        compact
        columns="grid-cols-1 sm:grid-cols-2"
        label={c.grade_label}
        tiles={GRADES.map((g) => ({ value: String(g), title: w.grade(g), signal: SIGNAL_OF[GRADE_TONE[g]] }))}
        value={String(value.grade)}
        onChange={(v) => {
          const grade = Number(v) as DamageGrade;
          // Grade 5 : plus rien ne tient ; on ne garde pas un choix devenu impossible.
          onChange({ ...value, grade, habitability: grade === 5 ? "no" : value.habitability });
        }}
      />
      <div>
        <ChoiceTiles<Habitability>
          compact
          columns="grid-cols-1 min-[420px]:grid-cols-3"
          label={c.state_label}
          tiles={(destroyed ? (["no"] as const) : STATES).map((h) => ({ value: h, title: w.state(kind, h), signal: SIGNAL_OF[STATE_TONE[h]] }))}
          value={value.habitability}
          onChange={(habitability) => onChange({ ...value, habitability })}
        />
        {destroyed && <FieldNote>{c.grade5_hint}</FieldNote>}
      </div>
      {asksPeople(kind, value) && (
        <div>
          <div className="max-w-xs">
            <Stepper label={c.people_label} value={value.displaced} min={0} max={DAMAGE_LIMITS.displaced} onChange={(displaced) => onChange({ ...value, displaced })} />
          </div>
          <FieldNote>{c.people_hint}</FieldNote>
        </div>
      )}
    </>
  );
}

/** Ce que l'évaluateur a vu de plus. */
export function EvaluationNote({ value, onChange }: { value: EvaluationDraft; onChange: (v: EvaluationDraft) => void }) {
  const { c } = useDamageWords();
  return (
    <AreaField
      hideLabel
      label={c.note_label}
      value={value.note}
      maxLength={DAMAGE_LIMITS.note}
      placeholder={c.note_ph}
      onChange={(note) => onChange({ ...value, note })}
      hint={value.note.length > DAMAGE_LIMITS.note * 0.8 ? <span className="tabular-nums">{tpl(c.chars, { n: value.note.length, max: DAMAGE_LIMITS.note })}</span> : undefined}
    />
  );
}

type Shown = Omit<EvaluationDraft, "note">;

/** Ce que l'aperçu dit de l'évaluation saisie, ou de l'écart avec celle d'avant. */
export function useEvaluationFacts() {
  const w = useDamageWords();
  const { n } = useFormat();
  return (kind: DamageKind, d: Shown, from: Shown = d) => {
    const grade = (x: Shown) => (x.grade === "" ? "—" : w.grade(x.grade));
    const state = (x: Shown) => (x.habitability === "" ? "—" : w.state(kind, x.habitability));
    const people = (x: Shown) => n(asksPeople(kind, x) ? x.displaced : 0);
    return [
      { label: w.c.grade_label, value: <Delta from={grade(from)} to={grade(d)} /> },
      { label: w.c.state_label, value: <Delta from={state(from)} to={state(d)} /> },
      ...(asksPeople(kind, d) || asksPeople(kind, from) ? [{ label: w.c.col_people, value: <Delta from={people(from)} to={people(d)} /> }] : []),
    ];
  };
}

type Ready = EvaluationDraft & { grade: DamageGrade; habitability: Habitability };

/** Le brouillon est complet (grade et état choisis, cohérents). */
export function draftReady(d: EvaluationDraft): d is Ready {
  return d.grade !== "" && d.habitability !== "" && (d.grade !== 5 || d.habitability === "no");
}

/** L'évaluation telle que l'API l'attend. */
export const evaluationBody = (kind: DamageKind, d: Ready) => ({
  grade: d.grade,
  habitability: d.habitability,
  displaced: asksPeople(kind, d) ? d.displaced : 0,
  ...(d.note.trim() ? { note: d.note.trim() } : {}),
});
