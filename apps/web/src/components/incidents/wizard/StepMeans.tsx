"use client";

import { COMPOSE_LABEL, SideMark, Stepper } from "@/components/console";
import { useDict, useModules } from "@/lib/store";
import { casualtySecondary, needsMorgue, parseCount, type WizardForm } from "@/lib/incidents/wizard";
import { sideOfHospital, sideOfUnit } from "@/lib/sides";
import type { Unit } from "@/lib/types";
import type { AssignerView } from "@/lib/useAssigner";
import type { PostOf } from "@/lib/useUnitPosts";
import { ResponderRow } from "./ResponderRow";
import { UnitRow } from "./UnitRow";
import type { WizardActions } from "./useWizardForm";

type Ranked = { id: string; nom: string; ville: string; km: number | null };
type RankedUnit = Ranked & Pick<Unit, "corps" | "region" | "dispo">;

/** Le bilan humain : trois compteurs, celui du milieu suit la nature de l'incident. */
export function TollFields({ form, patch }: { form: WizardForm; patch: WizardActions["patch"] }) {
  const m = useModules();
  const fields = ["dead", casualtySecondary(form.type).field, "missing"] as const;
  return (
    <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-3">
      {fields.map((f) => (
        <Stepper key={f} label={m.wizard[f]} value={parseCount(form[f])} onChange={(v) => patch({ [f]: String(v) })} />
      ))}
    </div>
  );
}

/** Les premiers intervenants, du plus proche au plus loin du point. */
export function MeansFields({
  form,
  actions,
  nearUnits,
  nearHosps,
  nearMorgues,
  assigner,
  postOf,
}: {
  form: WizardForm;
  actions: WizardActions;
  nearUnits: RankedUnit[];
  nearHosps: (Ranked & { kind?: string })[];
  nearMorgues: Ranked[];
  /** Les unités que ce compte affecte (aucune : il lit celles qui le sont déjà). */
  assigner: AssignerView;
  /** Où sert déjà chaque unité. */
  postOf: PostOf;
}) {
  const t = useDict();
  const m = useModules();
  const wz = m.operations.wizard;
  const picked = (n: number) => (n > 0 ? <span className="ms-1 tabular-nums text-sec">({n})</span> : null);
  const proposed = nearUnits.filter(assigner.assigns);
  // On suggère la plus proche des unités libres : prendre celle d'un autre incident est un choix, pas un conseil.
  const free = proposed.find((u) => postOf(u).free)?.id;
  const readOnly = nearUnits.filter((u) => form.units.includes(u.id) && !assigner.assigns(u));
  const list = "flex max-h-[34dvh] flex-col gap-2 overflow-y-auto p-0.5 pe-1";
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <fieldset className="min-w-0">
        <legend className={COMPOSE_LABEL}>
          {t.wz_units_near}
          {picked(form.units.length)}
        </legend>
        {proposed.length > 0 && (
          <div className={list}>
            {proposed.map((u) => (
              <UnitRow
                key={u.id}
                unit={u}
                post={postOf(u)}
                selected={form.units.includes(u.id)}
                suggested={form.pt !== null && u.id === free}
                marked={assigner.sides.length > 1}
                onToggle={actions.toggleUnit}
              />
            ))}
          </div>
        )}
        {proposed.length > 0 && <p className="mt-2 text-xs text-fg-3">{wz.units_ordered}</p>}
        {/* Celles de l'autre côté : déjà affectées, elles se lisent ; les affecter ne revient pas à ce compte. */}
        {assigner.sides.length < 2 && <p className={`text-xs text-fg-3 ${proposed.length > 0 ? "mt-2" : ""}`}>{wz.units_by_command}</p>}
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
        <legend className={COMPOSE_LABEL}>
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
          <legend className={COMPOSE_LABEL}>
            {t.wz_morgues_near}
            {picked(form.morgues.length)}
          </legend>
          <p className="mb-2 text-xs text-fg-3">{t.wz_morgues_hint}</p>
          <div className="grid max-h-[34dvh] grid-cols-1 gap-2 overflow-y-auto p-0.5 pe-1 sm:grid-cols-2">
            {nearMorgues.map((s, i) => (
              <ResponderRow key={s.id} item={s} selected={form.morgues.includes(s.id)} suggested={form.pt !== null && i === 0} onToggle={actions.toggleMorgue} />
            ))}
            {nearMorgues.length === 0 && <p className="text-xs text-fg-3">{t.wz_morgues_none}</p>}
          </div>
        </fieldset>
      )}
    </div>
  );
}
