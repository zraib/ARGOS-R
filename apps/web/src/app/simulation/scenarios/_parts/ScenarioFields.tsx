"use client";

// ============================================================================
// IRIS — les étapes d'un scénario : ce qu'on suppose, où, ce que le modèle
// demande, et le bilan qu'on pose
//
// Communes à l'inscription et à la modification (ADR 0059). L'aléa commande
// les paramètres : changer d'aléa change la liste des champs, et les bornes
// sont celles du serveur, pour que l'écran ne propose que ce qu'il acceptera.
// Le bilan, lui, n'est jamais calculé : il est posé par l'auteur.
// ============================================================================

import { useEffect, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { AreaField, ChoiceTiles, ComposerStep, ComposerSummary, Delta, PointPicker, SelectField, TextField, type PreflightItem } from "@/components/console";
import { useScenarioWords } from "@/components/scenarios/words";
import { fuelOf } from "@/lib/fire/fuels";
import {
  CHOICES_OF,
  COUNTRY_CENTRE,
  FAULT_MECHANISMS,
  FREE_QUAKE_FIELDS,
  HAZARD_ICON,
  contentOf,
  FLOOD_SOURCES,
  FUEL_KINDS,
  SCENARIO_HAZARDS,
  SCENARIO_LIMITS,
  SPILL_KINDS,
  TSUNAMI_FAULTS,
  draftFor,
  fieldsOf,
  floodParamsFor,
  floodSourceOf,
  type FloodSource,
  type Scenario,
  type ScenarioDraft,
  type ScenarioHazard,
  type ScenarioParams,
  type ScenarioToll,
} from "@/lib/scenarios";

const TOLL_FIELDS = ["injured", "urgent", "dead", "sheltered", "units"] as const;

export function ScenarioFields({ value, onChange, lockHazard = false }: { value: ScenarioDraft; onChange: (v: ScenarioDraft) => void; /** L'aléa d'un scénario déjà calculé ne se change pas à la légère : la fenêtre le dit, elle ne l'interdit pas. */ lockHazard?: boolean }) {
  const m = useModules();
  const d = m.simu.scen;
  const w = useScenarioWords();
  const f = useFormat();
  const provinces = useArgos((s) => s.provinces);
  const lang = useArgos((s) => s.lang);
  const substances = useArgos((s) => s.nrbcSubstances);
  const ensureSubstances = useArgos((s) => s.ensureNrbcSubstances);
  // Le catalogue ne se charge que pour un panache : c'est lui qui donne à l'ERG ses distances.
  useEffect(() => {
    if (value.hazard === "plume") void ensureSubstances();
  }, [value.hazard, ensureSubstances]);
  const ok = draftChecks(value);
  const set = (patch: Partial<ScenarioDraft>) => onChange({ ...value, ...patch });
  const setParam = (key: string, v: number | string | boolean) => set({ params: { ...value.params, [key]: v } as ScenarioParams });
  const setToll = (key: (typeof TOLL_FIELDS)[number], v: number) => set({ toll: { ...value.toll, [key]: v } as ScenarioToll });
  const fields = fieldsOf(value.hazard, value.params);
  const choices = CHOICES_OF[value.hazard];
  /** Une faille connue porte sa géométrie ; un séisme libre se décrit, et part des valeurs conseillées. */
  const setFault = (fault: string) => {
    const kept = Object.fromEntries(Object.entries(value.params).filter(([k]) => k !== "mechanism" && !FREE_QUAKE_FIELDS.some((p) => p.key === k)));
    const free = fault === "custom" ? { mechanism: "reverse", ...Object.fromEntries(FREE_QUAKE_FIELDS.map((p) => [p.key, p.preset])) } : {};
    set({ params: { ...kept, ...free, fault } as ScenarioParams });
  };
  /** Chaque source de crue se décrit par ses propres grandeurs : en changer garde ce qui vaut encore, et pose le reste aux valeurs conseillées. */
  const setSource = (source: string) => set({ params: floodParamsFor(source as FloodSource, value.params) });
  /** La substance vient du catalogue, avec son nom dans la langue de l'écran ; « non précisée » retire les deux. */
  const setSubstance = (id: string) => {
    const { substanceId: _id, substanceName: _name, ...rest } = value.params;
    const picked = substances.find((x) => x.id === id);
    set({ params: (picked ? { ...rest, substanceId: picked.id, substanceName: picked.labels[lang] } : rest) as ScenarioParams });
  };
  /** Une fiche écrite avant le catalogue porte un nom libre : il reste proposé tant qu'on ne choisit rien d'autre. */
  const typed = !value.params.substanceId && value.params.substanceName ? String(value.params.substanceName) : null;
  const picked = substances.find((x) => x.id === value.params.substanceId);
  const ll = value.place.ll;

  return (
    <>
      <ComposerStep index={1} title={d.step_what} done={ok.name}>
        <div className="flex flex-col gap-4">
          <TextField label={d.name_label} value={value.name} maxLength={SCENARIO_LIMITS.name} placeholder={d.name_ph} onChange={(name) => set({ name })} />
          <ChoiceTiles<ScenarioHazard>
            label={d.col_hazard}
            columns="grid-cols-2 sm:grid-cols-3"
            tiles={SCENARIO_HAZARDS.map((h) => ({ value: h, title: w.hazard(h), icon: HAZARD_ICON[h], sub: w.models(h) }))}
            value={value.hazard}
            onChange={(hazard) => hazard !== value.hazard && onChange({ ...draftFor(hazard), name: value.name, place: value.place, toll: value.toll, ...(value.note ? { note: value.note } : {}) })}
          />
          {lockHazard && value.hazard && <p className="text-xs leading-snug text-amber-800 dark:text-amber-400">{d.edit_warn}</p>}
        </div>
      </ComposerStep>

      <ComposerStep index={2} title={d.step_where} hint={value.hazard === "tsunami" ? d.place_hint_coast : d.place_hint} done={ok.place}>
        <div className="flex flex-col gap-4">
          <PointPicker
            value={ll}
            fallback={COUNTRY_CENTRE}
            title={value.name.trim() || d.new}
            onPick={(pos, place) => set({ place: { ...value.place, ll: pos, ...(place.province ? { province: place.province } : {}), ...(place.region ? { region: place.region } : {}) } })}
            onClear={() => set({ place: { ...value.place, ll: null } })}
          />
          <TextField label={d.place_label} value={value.place.label ?? ""} maxLength={SCENARIO_LIMITS.place} placeholder={d.place_ph} onChange={(label) => set({ place: { ...value.place, label } })} />
          {(value.place.province || value.place.region) && (
            <p className="text-xs text-fg-3">
              <bdi>{[value.place.province, value.place.region].filter(Boolean).join(" · ")}</bdi>
              {provinces.length === 0 && ""}
            </p>
          )}
        </div>
      </ComposerStep>

      <ComposerStep index={3} title={d.step_params} hint={w.models(value.hazard)} done={ok.params}>
        <div className="flex flex-col gap-4">
          {choices.includes("fault") && (
            <SelectField label={d.param.fault} value={String(value.params.fault ?? "hsf")} options={TSUNAMI_FAULTS.map((k) => ({ value: k, label: d.fault_name[k] }))} onChange={setFault} hint={value.params.fault === "custom" ? d.fault_free_hint : d.fault_known_hint} />
          )}
          {value.params.fault === "custom" && (
            <SelectField label={d.param.mechanism} value={String(value.params.mechanism ?? "reverse")} options={FAULT_MECHANISMS.map((k) => ({ value: k, label: d.mechanism[k] }))} onChange={(v) => setParam("mechanism", v)} />
          )}
          {choices.includes("source") && (
            <SelectField label={d.param.source} value={floodSourceOf(value.params)} options={FLOOD_SOURCES.map((k) => ({ value: k, label: d.flood_source[k] }))} onChange={setSource} hint={d.flood_source_what[floodSourceOf(value.params)]} />
          )}
          {value.hazard === "plume" && (
            <SelectField
              label={d.param.substanceName}
              value={String(value.params.substanceId ?? (typed ? "__typed" : ""))}
              options={[
                { value: "", label: d.substance_none },
                ...(typed ? [{ value: "__typed", label: typed }] : []),
                ...substances.map((x) => ({ value: x.id, label: x.un ? tpl(d.substance_option, { name: x.labels[lang], un: x.un }) : x.labels[lang] })),
              ]}
              onChange={(v) => v !== "__typed" && setSubstance(v)}
              hint={picked ? (picked.small && picked.large ? d.substance_erg : d.substance_no_erg) : d.substance_hint}
            />
          )}
          {choices.includes("spill") && (
            <ChoiceTiles<"small" | "large">
              compact
              label={d.param.spill}
              columns="grid-cols-2"
              tiles={SPILL_KINDS.map((k) => ({ value: k, title: d.spill_kind[k], sub: d.spill_what[k] }))}
              value={value.params.spill === "small" ? "small" : "large"}
              onChange={(v) => setParam("spill", v)}
            />
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {fields.map((p) => {
              const v = Number((value.params as Record<string, number | undefined>)[String(p.key)] ?? p.preset);
              return (
                <TextField
                  key={String(p.key)}
                  code
                  type="number"
                  inputMode="decimal"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  label={w.param(p.key)}
                  value={String(v)}
                  hint={`${w.paramValue(p.key, { [String(p.key)]: v } as ScenarioParams, p)} · ${w.paramValue(p.key, { [String(p.key)]: p.min } as ScenarioParams, p)} – ${w.paramValue(p.key, { [String(p.key)]: p.max } as ScenarioParams, p)}`}
                  error={v < p.min || v > p.max ? d.check_params : undefined}
                  onChange={(x) => setParam(String(p.key), x === "" ? p.min : Number(x))}
                />
              );
            })}
          </div>
          {choices.includes("fuel") && (
            <SelectField
              label={d.param.fuel}
              value={fuelOf(value.params.fuel) ?? "matorral"}
              options={FUEL_KINDS.map((k) => ({ value: k, label: d.fuel_kind[k] }))}
              onChange={(v) => setParam("fuel", v)}
              hint={m.simu.fire.fuel_what[fuelOf(value.params.fuel) ?? "matorral"]}
            />
          )}
          {choices.includes("night") && (
            <ChoiceTiles<"day" | "night">
              compact
              label={d.param.night}
              columns="grid-cols-2"
              tiles={[{ value: "day", title: d.moment.day }, { value: "night", title: d.moment.night }]}
              value={value.params.night ? "night" : "day"}
              onChange={(v) => setParam("night", v === "night")}
            />
          )}
        </div>
      </ComposerStep>

      <ComposerStep index={4} title={d.step_toll} hint={d.toll_hint} done={ok.toll}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {TOLL_FIELDS.map((k) => (
            <TextField
              key={k}
              code
              label={d.toll_field[k]}
              value={String((value.toll as Record<string, number>)[k] ?? 0)}
              inputMode="numeric"
              onChange={(v) => setToll(k, Math.max(0, Math.min(k === "units" ? SCENARIO_LIMITS.units : SCENARIO_LIMITS.toll, Math.round(Number(v.replace(/[^\d]/g, "")) || 0))))}
            />
          ))}
        </div>
      </ComposerStep>

      <ComposerStep index={5} last title={d.step_note} optional={m.console.compose.optional} done={!!value.note?.trim()}>
        <AreaField
          label={d.note_label}
          value={value.note ?? ""}
          maxLength={SCENARIO_LIMITS.note}
          placeholder={d.note_ph}
          onChange={(note) => set({ note })}
          hint={(value.note ?? "").length > SCENARIO_LIMITS.note * 0.8 ? tpl(d.chars, { n: f.n((value.note ?? "").length), max: f.n(SCENARIO_LIMITS.note) }) : undefined}
        />
      </ComposerStep>
    </>
  );
}

/** Ce qu'un scénario demande avant d'être inscrit ou modifié. */
export function draftChecks(v: ScenarioDraft): { name: boolean; place: boolean; params: boolean; toll: boolean } {
  const params = fieldsOf(v.hazard, v.params).every((p) => {
    const x = (v.params as Record<string, number | undefined>)[String(p.key)];
    return typeof x === "number" && x >= p.min && x <= p.max;
  });
  const toll = TOLL_FIELDS.some((k) => ((v.toll as Record<string, number>)[k] ?? 0) > 0);
  return { name: v.name.trim().length > 0, place: v.place.ll !== null, params, toll };
}

/** La liste de contrôle de la fenêtre. Le bilan n'y figure pas : un scénario peut s'inscrire avant d'être chiffré. */
export function useScenarioChecks(value: ScenarioDraft): PreflightItem[] {
  const d = useModules().simu.scen;
  const ok = draftChecks(value);
  return [
    { key: "name", label: d.check_name, ok: ok.name },
    { key: "place", label: d.check_place, ok: ok.place },
    { key: "params", label: d.check_params, ok: ok.params },
  ];
}

/** Le scénario tel qu'on le relira. `from` : la fiche avant ce qu'on change. */
export function ScenarioSheet({ code, value, from, marks }: { code?: string; value: ScenarioDraft; from?: Scenario; marks?: ReactNode }) {
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const of = (s: ScenarioDraft) => ({
    hazard: w.hazard(s.hazard),
    place: [s.place.label, s.place.province].filter(Boolean).join(" · ") || d.place_missing,
    params: w.params({ hazard: s.hazard, params: s.params }),
    toll: w.toll(s.toll as ScenarioToll),
    model: w.models(s.hazard),
  });
  const to = of(value);
  const before = from && of(contentOf(from));
  const fact = (key: keyof typeof to) => (before ? <Delta from={before[key]} to={to[key]} /> : to[key]);
  return (
    <ComposerSummary
      code={code}
      title={value.name.trim() || d.new}
      marks={marks}
      facts={[
        { label: d.col_hazard, value: fact("hazard") },
        { label: d.place, value: <span dir="auto">{fact("place")}</span> },
        { label: d.model_label, value: fact("model") },
        { label: d.step_params, value: <span dir="auto">{fact("params")}</span> },
        { label: d.toll, value: <span dir="auto">{fact("toll")}</span> },
      ]}
    />
  );
}
