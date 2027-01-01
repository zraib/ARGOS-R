"use client";

// ============================================================================
// IRIS — les étapes d'un plan : ce qu'il est, où il vaut, ce qu'il fait faire
//
// Communes à l'inscription et à la modification. Aléas, régions, fonctions et
// délais se choisissent dans des listes : c'est ce qui permet à la veille de
// dire ce qui n'est pas couvert, et au déclenchement de prévenir chacun.
// ============================================================================

import type { ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { regionsOf } from "@/lib/geo";
import { AreaField, ChipPicker, ChoiceTiles, ComposerStep, ComposerSummary, Delta, SelectField, TextField, type PreflightItem } from "@/components/console";
import { usePlanWords } from "@/components/plans/words";
import { dayDate } from "@/lib/anticipation/vigilance";
import { DELAYS, PLAN_HAZARDS, PLAN_LIMITS, PLAN_OWNERS, draftChecks, type ActionDraft, type Plan, type PlanDraft } from "@/lib/plans";

let counter = 0;
const newAction = (): ActionDraft => ({ key: `new-${++counter}`, text: "", owner: "", delay: 0 });

export function PlanFields({ value, onChange, last = true }: { value: PlanDraft; onChange: (v: PlanDraft) => void; /** Révision et note ferment la fenêtre. */ last?: boolean }) {
  const m = useModules();
  const a = m.anticipation.plans;
  const w = usePlanWords();
  const f = useFormat();
  const provinces = useArgos((s) => s.provinces);
  const ok = draftChecks(value);
  const set = (patch: Partial<PlanDraft>) => onChange({ ...value, ...patch });
  const change = (key: string, patch: Partial<ActionDraft>) => set({ actions: value.actions.map((x) => (x.key === key ? { ...x, ...patch } : x)) });
  const owners = PLAN_OWNERS.map((r) => ({ value: r, label: w.role(r) }));

  return (
    <>
      <ComposerStep index={1} title={m.fenetres.step.plan} done={ok.name && ok.version}>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
            <TextField label={a.name_label} value={value.name} maxLength={PLAN_LIMITS.name} placeholder={a.name_ph} onChange={(name) => set({ name })} />
            <TextField code label={a.version_label} value={value.version} maxLength={PLAN_LIMITS.version} placeholder={a.version_ph} onChange={(version) => set({ version })} />
          </div>
          <div>
            <ChipPicker legend={a.hazards_label} options={PLAN_HAZARDS.map((h) => ({ value: h, label: w.hazard(h) }))} value={value.hazards} onChange={(hazards) => set({ hazards })} />
            <p className="mt-1.5 text-xs leading-snug text-fg-3">{a.hazards_hint}</p>
          </div>
        </div>
      </ComposerStep>

      <ComposerStep index={2} title={a.step_scope} done={ok.scope}>
        <div className="flex flex-col gap-4">
          <ChoiceTiles<"regions" | "national">
            compact
            hideLabel
            label={a.scope_label}
            columns="grid-cols-2"
            tiles={[{ value: "regions", title: a.scope_regions }, { value: "national", title: a.national }]}
            value={value.national ? "national" : "regions"}
            onChange={(x) => set({ national: x === "national" })}
          />
          {!value.national && <ChipPicker legend={a.regions_label} options={regionsOf(provinces).map((r) => ({ value: r, label: r }))} value={value.regions} onChange={(regions) => set({ regions })} />}
          <TextField label={a.place_label} value={value.place} maxLength={PLAN_LIMITS.place} placeholder={a.place_ph} onChange={(place) => set({ place })} />
        </div>
      </ComposerStep>

      <ComposerStep index={3} title={a.step_actions} hint={a.actions_hint} done={ok.actions && value.actions.length > 0}>
        <div className="flex flex-col gap-3">
          <ol className="flex flex-col gap-3">
            {value.actions.map((x, i) => {
              const n = f.n(i + 1);
              return (
                <li key={x.key} className="flex flex-col gap-2.5 rounded-xl border border-line p-3">
                  <div className="flex items-end gap-2">
                    <TextField className="flex-1" label={tpl(a.action_label, { n })} value={x.text} maxLength={PLAN_LIMITS.action} placeholder={a.action_ph} onChange={(text) => change(x.key, { text })} />
                    <button
                      type="button"
                      aria-label={tpl(a.drop_action, { n })}
                      title={tpl(a.drop_action, { n })}
                      className="btn-discret h-10 w-10 shrink-0 justify-center p-0 max-lg:h-11 max-lg:w-11"
                      onClick={() => set({ actions: value.actions.filter((y) => y.key !== x.key) })}
                    >
                      <Icon path={UI_ICONS.trash} size={15} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <SelectField label={a.owner_label} value={x.owner} choose={a.owner_choose} options={owners} onChange={(owner) => change(x.key, { owner: owner as ActionDraft["owner"] })} />
                    <SelectField
                      label={a.delay_label}
                      value={String(x.delay)}
                      options={[...new Set([...DELAYS, x.delay])].sort((p, q) => p - q).map((d) => ({ value: String(d), label: w.delay(d) }))}
                      onChange={(d) => change(x.key, { delay: Number(d) })}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
          {value.actions.length < PLAN_LIMITS.actions ? (
            <button type="button" className="btn-secondaire cible-tactile self-start text-[13px]" onClick={() => set({ actions: [...value.actions, newAction()] })}>
              <Icon path={UI_ICONS.plus} size={14} strokeWidth={2.4} />
              {a.add_action}
            </button>
          ) : (
            <p className="text-xs text-fg-3">{tpl(a.actions_max, { max: f.n(PLAN_LIMITS.actions) })}</p>
          )}
        </div>
      </ComposerStep>

      <ComposerStep index={4} last={last} title={a.step_follow} optional={m.console.compose.optional} done={!!value.reviewBy || !!value.note.trim()}>
        <div className="flex flex-col gap-4">
          <TextField type="date" code className="sm:max-w-[14rem]" label={a.review_label} value={value.reviewBy} onChange={(reviewBy) => set({ reviewBy })} />
          <AreaField
            label={a.note_label}
            value={value.note}
            maxLength={PLAN_LIMITS.note}
            placeholder={a.note_ph}
            onChange={(note) => set({ note })}
            hint={value.note.length > PLAN_LIMITS.note * 0.8 ? tpl(a.chars, { n: f.n(value.note.length), max: f.n(PLAN_LIMITS.note) }) : undefined}
          />
        </div>
      </ComposerStep>
    </>
  );
}

/** Ce qu'un plan demande avant d'être inscrit ou modifié. */
export function usePlanChecks(value: PlanDraft): PreflightItem[] {
  const m = useModules();
  const a = m.anticipation.plans;
  const ok = draftChecks(value);
  return [
    { key: "name", label: m.console.compose.check_name, ok: ok.name },
    { key: "version", label: m.fenetres.ck.version, ok: ok.version },
    { key: "scope", label: a.check_scope, ok: ok.scope },
    { key: "actions", label: a.check_actions, ok: ok.actions },
  ];
}

/** Le plan tel qu'on le relira. `from` : le plan avant ce qu'on change. */
export function PlanSheet({ code, value, from, marks }: { code?: string; value: PlanDraft; from?: Plan; marks?: ReactNode }) {
  const a = useModules().anticipation.plans;
  const w = usePlanWords();
  const f = useFormat();
  const of = (p: Pick<PlanDraft, "hazards" | "national" | "regions" | "place" | "version" | "reviewBy"> & { actions: readonly unknown[] }) => ({
    hazards: w.hazards(p.hazards),
    scope: w.scope({ ...p, place: p.place.trim() }),
    version: p.version.trim() || "—",
    review: p.reviewBy ? f.date(dayDate(p.reviewBy)) : a.no_review,
    actions: f.n(p.actions.length),
  });
  const to = of(value);
  const before = from && of({ ...from, reviewBy: from.reviewBy ?? "" });
  const fact = (key: keyof typeof to) => (before ? <Delta from={before[key]} to={to[key]} /> : to[key]);
  return (
    <ComposerSummary
      code={code}
      title={value.name.trim() || a.new_plan}
      marks={marks}
      facts={[
        { label: a.col_hazards, value: fact("hazards") },
        { label: a.col_scope, value: <span dir="auto">{fact("scope")}</span> },
        { label: a.col_actions, value: fact("actions") },
        { label: a.version_label, value: <span dir="ltr">{fact("version")}</span> },
        { label: a.col_review, value: fact("review") },
      ]}
    />
  );
}
