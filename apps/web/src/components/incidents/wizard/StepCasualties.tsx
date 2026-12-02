"use client";

import { useId } from "react";
import { useDict, useModules } from "@/lib/store";
import { casualtySecondary, needsMorgue, type WizardForm } from "@/lib/incidents/wizard";
import { ResponderRow } from "./ResponderRow";
import { fieldCls, hintCls, labelCls, sectionCls } from "./styles";
import type { WizardActions } from "./useWizardForm";

type Ranked = { id: string; nom: string; ville: string; km: number | null };

/** Étape 3 — bilan humain et premiers intervenants suggérés par proximité. */
export function StepCasualties({
  form,
  actions,
  nearUnits,
  nearHosps,
  nearMorgues,
}: {
  form: WizardForm;
  actions: WizardActions;
  nearUnits: Ranked[];
  nearHosps: Ranked[];
  nearMorgues: Ranked[];
}) {
  const t = useDict();
  const m = useModules();
  const uid = useId();
  const secondary = casualtySecondary(form.type);
  const count = (field: "dead" | "missing" | typeof secondary.field, label: string) => (
    <div>
      <label htmlFor={`${uid}-${field}`} className={labelCls}>{label}</label>
      <input
        id={`${uid}-${field}`}
        type="number"
        inputMode="numeric"
        min={0}
        className={`${fieldCls} tabular-nums`}
        placeholder="0"
        value={form[field]}
        onChange={(e) => actions.patch({ [field]: e.target.value })}
      />
    </div>
  );
  const picked = (n: number) => (n > 0 ? <span className="ms-1 tabular-nums text-accent">({n})</span> : null);
  // Hauteur bornée en dvh : la barre d'adresse mobile rétracte `vh`.
  const list = "flex max-h-[34dvh] flex-col gap-2 overflow-y-auto p-0.5 pe-1";
  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className={sectionCls}>{t.wz_casualties}</legend>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {count("dead", m.wizard.dead)}
          {/* Le champ central suit la nature de l'incident : blessés, infectés ou contaminés. */}
          {count(secondary.field, m.wizard[secondary.field])}
          {count("missing", m.wizard.missing)}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className={sectionCls}>
            {t.wz_units_near}
            {picked(form.units.length)}
          </legend>
          <div className={list}>
            {nearUnits.map((u, i) => (
              <ResponderRow key={u.id} item={u} selected={form.units.includes(u.id)} suggested={form.pt !== null && i === 0} onToggle={actions.toggleUnit} />
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={sectionCls}>
            {t.wz_hospitals_near}
            {picked(form.hospitals.length)}
          </legend>
          <div className={list}>
            {nearHosps.map((h, i) => (
              <ResponderRow key={h.id} item={h} selected={form.hospitals.includes(h.id)} suggested={form.pt !== null && i === 0} onToggle={actions.toggleHosp} />
            ))}
          </div>
        </fieldset>
        {/* Un décès au moins : les sites mortuaires se proposent comme les unités et les hôpitaux. */}
        {needsMorgue(form) && (
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className={sectionCls}>
              {t.wz_morgues_near}
              {picked(form.morgues.length)}
            </legend>
            <p className={`mb-2 ${hintCls}`}>{t.wz_morgues_hint}</p>
            <div className="grid max-h-[34dvh] grid-cols-1 gap-2 overflow-y-auto p-0.5 pe-1 sm:grid-cols-2">
              {nearMorgues.map((s, i) => (
                <ResponderRow key={s.id} item={s} selected={form.morgues.includes(s.id)} suggested={form.pt !== null && i === 0} onToggle={actions.toggleMorgue} />
              ))}
              {nearMorgues.length === 0 && <p className={hintCls}>{t.wz_morgues_none}</p>}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
