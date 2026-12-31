"use client";

// ============================================================================
// IRIS — ce qu'on dit d'une victime, à l'enregistrement et au nouveau tri :
// le service dont elle a besoin, l'observation
// ============================================================================

import { useId } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { useModules } from "@/lib/store";
import { CARE_SPECIALTIES, type CareSpecialty } from "@/lib/field-hospitals";
import { TRIAGE_LIMITS } from "@/lib/triage";

/** Le nom d'un service ; une clé inconnue s'affiche telle quelle. */
export function useSpecialtyLabel(): (key: string | undefined) => string {
  const items = useModules().console.care.items;
  return (key) => (key ? (items[key as CareSpecialty] ?? key) : "");
}

export function SpecialtyField({ value, onChange }: { value: CareSpecialty | ""; onChange: (v: CareSpecialty | "") => void }) {
  const e = useModules().evacuation;
  const label = useSpecialtyLabel();
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={COMPOSE_LABEL}>{e.specialty}</label>
      <select id={id} className={COMPOSE_INPUT} value={value} onChange={(ev) => onChange(ev.target.value as CareSpecialty | "")}>
        <option value="">{e.specialty_none}</option>
        {CARE_SPECIALTIES.map((s) => (
          <option key={s} value={s}>{label(s)}</option>
        ))}
      </select>
    </div>
  );
}

export function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = useModules().conduite.triage;
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={COMPOSE_LABEL}>{c.note_label}</label>
      <textarea id={id} dir="auto" rows={2} className={`${COMPOSE_INPUT} resize-y`} value={value} maxLength={TRIAGE_LIMITS.note} placeholder={c.note_ph} onChange={(ev) => onChange(ev.target.value)} />
    </div>
  );
}
