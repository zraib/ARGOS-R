"use client";

// ============================================================================
// IRIS — les étapes d'un plan : le plan, sa zone et sa version, sa note
//
// Communes à l'inscription et à la modification. Les types et zones déjà
// inscrits sont proposés à la saisie, pour que le registre reste homogène.
// ============================================================================

import { useId, type ReactNode } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { AreaField, ComposerStep, ComposerSummary, Delta, TextField, type PreflightItem } from "@/components/console";
import { PLAN_LIMITS, type Plan, type PlanDraft } from "@/lib/plans";

export function PlanFields({
  value,
  onChange,
  types,
  zones,
  last = true,
}: {
  value: PlanDraft;
  onChange: (v: PlanDraft) => void;
  types: readonly string[];
  zones: readonly string[];
  /** La note est la dernière étape. */
  last?: boolean;
}) {
  const m = useModules();
  const a = m.anticipation.plans;
  const f = useFormat();
  const id = useId();
  const set = (patch: Partial<PlanDraft>) => onChange({ ...value, ...patch });
  const known = (key: string, list: readonly string[]) => (
    <datalist id={`${id}-${key}`}>
      {list.map((v) => (
        <option key={v} value={v} />
      ))}
    </datalist>
  );
  return (
    <>
      <ComposerStep index={1} title={m.fenetres.step.plan} done={!!value.name.trim() && !!value.type.trim()}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <TextField label={a.name_label} value={value.name} maxLength={PLAN_LIMITS.name} placeholder={a.name_ph} onChange={(name) => set({ name })} />
          <TextField label={a.type_label} list={`${id}-types`} value={value.type} maxLength={PLAN_LIMITS.type} placeholder={a.type_ph} onChange={(type) => set({ type })} />
          {known("types", types)}
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={m.fenetres.step.scope} done={!!value.zone.trim() && !!value.version.trim()}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <TextField label={a.zone_label} list={`${id}-zones`} value={value.zone} maxLength={PLAN_LIMITS.zone} placeholder={a.zone_ph} onChange={(zone) => set({ zone })} />
          <TextField code label={a.version_label} value={value.version} maxLength={PLAN_LIMITS.version} placeholder={a.version_ph} onChange={(version) => set({ version })} />
          {known("zones", zones)}
        </div>
      </ComposerStep>
      <ComposerStep index={3} last={last} title={a.note_label} optional={m.console.compose.optional} done={!!value.note.trim()}>
        <AreaField
          hideLabel
          label={a.note_label}
          value={value.note}
          maxLength={PLAN_LIMITS.note}
          placeholder={a.note_ph}
          onChange={(note) => set({ note })}
          hint={value.note.length > PLAN_LIMITS.note * 0.8 ? tpl(a.chars, { n: f.n(value.note.length), max: f.n(PLAN_LIMITS.note) }) : undefined}
        />
      </ComposerStep>
    </>
  );
}

/** Ce qu'un plan demande avant d'être inscrit ou modifié. */
export function usePlanChecks(value: PlanDraft): PreflightItem[] {
  const m = useModules();
  const ck = m.fenetres.ck;
  return [
    { key: "name", label: m.console.compose.check_name, ok: !!value.name.trim() },
    { key: "type", label: ck.plan_type, ok: !!value.type.trim() },
    { key: "zone", label: ck.zone, ok: !!value.zone.trim() },
    { key: "version", label: ck.version, ok: !!value.version.trim() },
  ];
}

/** Le plan tel qu'on le relira. `from` : le plan avant ce qu'on change. */
export function PlanSheet({ code, value, from, marks }: { code?: string; value: PlanDraft; from?: Plan; marks?: ReactNode }) {
  const a = useModules().anticipation.plans;
  const fact = (key: "type" | "zone" | "version") => {
    const to = value[key].trim() || "—";
    return <span dir={key === "version" ? "ltr" : "auto"}>{from ? <Delta from={from[key]} to={to} /> : to}</span>;
  };
  return (
    <ComposerSummary
      code={code}
      title={value.name.trim() || a.new_plan}
      marks={marks}
      facts={[
        { label: a.type_label, value: fact("type") },
        { label: a.zone_label, value: fact("zone") },
        { label: a.version_label, value: fact("version") },
      ]}
    />
  );
}
