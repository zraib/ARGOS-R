"use client";

import { useId } from "react";
import { SideMark } from "@/components/console";
import { useDict, useModules } from "@/lib/store";
import { casualtySecondary, needsMorgue, type WizardForm } from "@/lib/incidents/wizard";
import { sideOfHospital, sideOfUnit } from "@/lib/sides";
import type { AssignerView } from "@/lib/useAssigner";
import { ResponderRow } from "./ResponderRow";
import { fieldCls, hintCls, labelCls, sectionCls } from "./styles";
import type { WizardActions } from "./useWizardForm";

type Ranked = { id: string; nom: string; ville: string; km: number | null };
type RankedUnit = Ranked & { corps?: string; region?: string };

/** Étape 3 — bilan humain et premiers intervenants suggérés par proximité. */
export function StepCasualties({
  form,
  actions,
  nearUnits,
  nearHosps,
  nearMorgues,
  assigner,
}: {
  form: WizardForm;
  actions: WizardActions;
  nearUnits: RankedUnit[];
  nearHosps: (Ranked & { kind?: string })[];
  nearMorgues: Ranked[];
  /** Les unités que ce compte affecte (aucune : il lit celles qui le sont déjà). */
  assigner: AssignerView;
}) {
  const t = useDict();
  const m = useModules();
  const wz = m.operations.wizard;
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
  const proposed = nearUnits.filter(assigner.assigns);
  const readOnly = nearUnits.filter((u) => form.units.includes(u.id) && !assigner.assigns(u));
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
          {proposed.length > 0 && (
            <div className={list}>
              {proposed.map((u, i) => (
                <ResponderRow
                  key={u.id}
                  item={u}
                  selected={form.units.includes(u.id)}
                  suggested={form.pt !== null && i === 0}
                  marks={assigner.sides.length > 1 ? <SideMark side={sideOfUnit(u)} size="xs" /> : undefined}
                  onToggle={actions.toggleUnit}
                />
              ))}
            </div>
          )}
          {/* Celles de l'autre côté : déjà affectées, elles se lisent ; les affecter ne revient pas à ce compte. */}
          {assigner.sides.length < 2 && <p className={`${hintCls} ${proposed.length > 0 ? "mt-2" : ""}`}>{wz.units_by_command}</p>}
          {readOnly.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1.5">
              {readOnly.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-fg">
                  <span dir="auto" className="min-w-0 truncate">{u.nom}</span>
                  <SideMark side={sideOfUnit(u)} size="xs" />
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={sectionCls}>
            {t.wz_hospitals_near}
            {picked(form.hospitals.length)}
          </legend>
          <div className={list}>
            {nearHosps.map((h, i) => (
              <ResponderRow key={h.id} item={h} selected={form.hospitals.includes(h.id)} suggested={form.pt !== null && i === 0} marks={<SideMark side={sideOfHospital(h)} size="xs" />} onToggle={actions.toggleHosp} />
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
