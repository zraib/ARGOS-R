"use client";

// ============================================================================
// IRIS — les champs d'un plan : nom, type, zone, version, note
//
// Communs à l'inscription et à la modification. Les types et zones déjà
// inscrits sont proposés à la saisie, pour que le registre reste homogène.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { PLAN_LIMITS, type PlanDraft } from "@/lib/plans";
import { FIELD, HINT, LABEL } from "@/app/administration/_parts/AdminUI";

export function PlanFields({
  id,
  value,
  onChange,
  types,
  zones,
  autoFocus = false,
}: {
  id: string;
  value: PlanDraft;
  onChange: (v: PlanDraft) => void;
  types: readonly string[];
  zones: readonly string[];
  autoFocus?: boolean;
}) {
  const a = useModules().anticipation.plans;
  const set = (patch: Partial<PlanDraft>) => onChange({ ...value, ...patch });
  return (
    <>
      <div>
        <label htmlFor={`${id}-nom`} className={LABEL}>{a.name_label}</label>
        <input
          id={`${id}-nom`}
          dir="auto"
          className={FIELD}
          value={value.name}
          maxLength={PLAN_LIMITS.name}
          placeholder={a.name_ph}
          onChange={(e) => set({ name: e.target.value })}
          autoFocus={autoFocus}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]">
        <div className="min-w-0">
          <label htmlFor={`${id}-type`} className={LABEL}>{a.type_label}</label>
          <input
            id={`${id}-type`}
            dir="auto"
            className={FIELD}
            list={`${id}-types`}
            value={value.type}
            maxLength={PLAN_LIMITS.type}
            placeholder={a.type_ph}
            onChange={(e) => set({ type: e.target.value })}
          />
          <datalist id={`${id}-types`}>
            {types.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-zone`} className={LABEL}>{a.zone_label}</label>
          <input
            id={`${id}-zone`}
            dir="auto"
            className={FIELD}
            list={`${id}-zones`}
            value={value.zone}
            maxLength={PLAN_LIMITS.zone}
            placeholder={a.zone_ph}
            onChange={(e) => set({ zone: e.target.value })}
          />
          <datalist id={`${id}-zones`}>
            {zones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-version`} className={LABEL}>{a.version_label}</label>
          <input
            id={`${id}-version`}
            dir="ltr"
            className={`${FIELD} font-mono`}
            value={value.version}
            maxLength={PLAN_LIMITS.version}
            placeholder={a.version_ph}
            onChange={(e) => set({ version: e.target.value })}
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-note`} className={LABEL}>{a.note_label}</label>
        <textarea
          id={`${id}-note`}
          rows={3}
          dir="auto"
          className={`${FIELD} resize-y leading-relaxed`}
          placeholder={a.note_ph}
          value={value.note}
          maxLength={PLAN_LIMITS.note}
          onChange={(e) => set({ note: e.target.value })}
        />
        {value.note.length > PLAN_LIMITS.note * 0.8 && (
          <p className={`${HINT} tabular-nums`}>{tpl(a.chars, { n: value.note.length, max: PLAN_LIMITS.note })}</p>
        )}
      </div>
    </>
  );
}
