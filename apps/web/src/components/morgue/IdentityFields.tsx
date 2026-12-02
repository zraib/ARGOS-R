"use client";

import { useModules } from "@/lib/store";
import { SEXES, type IdentityDraft } from "@/lib/victims";
import type { Sex } from "@/lib/types";
import { FIELD, LABEL } from "@/components/responsibility/Shared";

// Repris par la saisie des victimes : mêmes gabarits que le reste des formulaires de capacité.
export const labelCls = LABEL;
export const inputCls = FIELD;

// Les aides pures du brouillon d'identité vivent dans lib/victims.ts (testables, partagées avec lib/morgue.ts).
export { EMPTY_IDENTITY, identityBody, identityDraftOf } from "@/lib/victims";
export type { IdentityDraft } from "@/lib/victims";

export function IdentityFields({
  value, onChange, sexes = SEXES, disabled = false,
}: {
  value: IdentityDraft;
  onChange: (next: IdentityDraft) => void;
  /** À la morgue, l'inconnu n'est plus une réponse : on ne propose que féminin et masculin. */
  sexes?: readonly Sex[];
  disabled?: boolean;
}) {
  const m = useModules();
  const set = (patch: Partial<IdentityDraft>) => onChange({ ...value, ...patch });
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="block">
        <span className={labelCls}>{m.victims.f_last}</span>
        <input className={inputCls} value={value.lastName} disabled={disabled} autoComplete="off" onChange={(e) => set({ lastName: e.target.value })} />
      </label>
      <label className="block">
        <span className={labelCls}>{m.victims.f_first}</span>
        <input className={inputCls} value={value.firstName} disabled={disabled} autoComplete="off" onChange={(e) => set({ firstName: e.target.value })} />
      </label>
      <label className="block">
        <span className={labelCls}>{m.victims.f_cni}</span>
        <input className={`${inputCls} font-mono placeholder:font-sans`} placeholder={m.victims.f_cni_ph} value={value.cni} disabled={disabled} autoComplete="off" onChange={(e) => set({ cni: e.target.value.toUpperCase() })} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block min-w-0">
          <span className={labelCls}>{m.resp.g_sex}</span>
          <select className={inputCls} value={value.sex} disabled={disabled} onChange={(e) => set({ sex: e.target.value as Sex })}>
            {sexes.map((s) => (
              <option key={s} value={s}>{m.resp.dvi_sex[s]}</option>
            ))}
          </select>
        </label>
        <label className="block min-w-0">
          <span className={labelCls}>{m.victims.f_age}</span>
          <input className={`${inputCls} tabular-nums`} type="number" min={0} max={130} inputMode="numeric" placeholder={m.victims.f_age_ph} value={value.age} disabled={disabled} onChange={(e) => set({ age: e.target.value })} />
        </label>
      </div>
    </div>
  );
}
