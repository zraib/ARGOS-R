"use client";

import { useId } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { useModules } from "@/lib/store";
import { SEXES, type IdentityDraft } from "@/lib/victims";
import type { Sex } from "@/lib/types";

// Les aides pures du brouillon d'identité vivent dans lib/victims.ts (testables, partagées avec lib/morgue.ts).
export { EMPTY_IDENTITY, identityBody, identityDraftOf } from "@/lib/victims";
export type { IdentityDraft } from "@/lib/victims";

/** Nom, prénom, CNI, âge et sexe : les mêmes champs sur le terrain, à l'hôpital et à la morgue. */
export function IdentityFields({ value, onChange, disabled = false }: { value: IdentityDraft; onChange: (next: IdentityDraft) => void; disabled?: boolean }) {
  const m = useModules();
  const id = useId();
  const set = (patch: Partial<IdentityDraft>) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-last`} className={COMPOSE_LABEL}>{m.victims.f_last}</label>
          <input id={`${id}-last`} dir="auto" className={COMPOSE_INPUT} value={value.lastName} disabled={disabled} autoComplete="off" onChange={(e) => set({ lastName: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${id}-first`} className={COMPOSE_LABEL}>{m.victims.f_first}</label>
          <input id={`${id}-first`} dir="auto" className={COMPOSE_INPUT} value={value.firstName} disabled={disabled} autoComplete="off" onChange={(e) => set({ firstName: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${id}-cni`} className={COMPOSE_LABEL}>{m.victims.f_cni}</label>
          <input id={`${id}-cni`} dir="ltr" className={`${COMPOSE_INPUT} font-mono placeholder:font-sans rtl:text-right`} placeholder={m.victims.f_cni_ph} value={value.cni} disabled={disabled} autoComplete="off" onChange={(e) => set({ cni: e.target.value.toUpperCase() })} />
        </div>
        <div>
          <label htmlFor={`${id}-age`} className={COMPOSE_LABEL}>{m.victims.f_age}</label>
          <input id={`${id}-age`} className={`${COMPOSE_INPUT} tabular-nums`} type="number" min={0} max={130} inputMode="numeric" placeholder={m.victims.f_age_ph} value={value.age} disabled={disabled} onChange={(e) => set({ age: e.target.value })} />
        </div>
      </div>
      <ChoiceTiles<Sex> label={m.resp.g_sex} compact columns="grid-cols-3" value={value.sex} onChange={(sex) => set({ sex })} tiles={SEXES.map((s) => ({ value: s, title: m.resp.dvi_sex[s] }))} />
    </>
  );
}
