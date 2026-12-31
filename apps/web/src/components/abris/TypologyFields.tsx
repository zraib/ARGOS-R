"use client";

// ============================================================================
// IRIS — le type d'un abri et ses places, dans les fenêtres d'ajout et de
// modification (ADR 0054)
//
// Trois tuiles pour le type ; les champs qui suivent ne demandent que ce qui se
// saisit, le total est écrit à côté. Quand un plan est composé, il porte le
// type et les places : les champs cèdent la place à ce qu'il donne.
// ============================================================================

import { useMemo, type ReactNode } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ChoiceTiles, Insignia, Stepper } from "@/components/console";
import { FAMILY_ICON } from "@/components/abris/signals";
import { PlanInk } from "@/components/abris/plan/PlanInk";
import type { ShelterBuilding, ShelterKind } from "@/lib/data/modules";
import { blankConfig, drawPlan, layoutTotals, planShelter, withLayout, type LayoutDraft } from "@/lib/maquette";
import { BUILDING_ORDER, SHELTER_KIND_ORDER, placesOf, toKind, type Typology } from "@/lib/shelter-typology";

export function useKindName(): (kind: ShelterKind) => string {
  const s = useModules().shelters;
  return (kind) => ({ dur: s.kind_hard, tentes: s.kind_tent, hybride: s.kind_hybrid })[kind];
}

export function KindTiles({ value, onChange }: { value: Typology; onChange: (t: Typology) => void }) {
  const m = useModules();
  const name = useKindName();
  return (
    <ChoiceTiles<ShelterKind>
      label={m.shelters.kind}
      columns="grid-cols-1 min-[420px]:grid-cols-3"
      tiles={SHELTER_KIND_ORDER.map((v) => ({ value: v, code: m.entites.ab.family[v].code, icon: FAMILY_ICON[v], title: name(v) }))}
      value={value.kind ?? ""}
      onChange={(kind) => onChange(toKind(value, kind))}
    />
  );
}

export function BuildingTiles({ value, onChange }: { value: ShelterBuilding; onChange: (b: ShelterBuilding) => void }) {
  const s = useModules().shelters;
  return (
    <ChoiceTiles<ShelterBuilding>
      label={s.building}
      compact
      columns="grid-cols-2 sm:grid-cols-5"
      tiles={BUILDING_ORDER.map((b) => ({ value: b, title: s[`b_${b}`] }))}
      value={value}
      onChange={onChange}
    />
  );
}

/** La nature du bâtiment et les nombres, selon le type ; `totalLabel` seulement quand la capacité se déduit. */
export function TypologyNumbers({ value, onChange }: { value: Typology; onChange: (t: Typology) => void }) {
  const m = useModules();
  const s = m.shelters;
  const { n } = useFormat();
  const set = (patch: Partial<Typology>) => onChange({ ...value, ...patch });
  const hard = value.kind === "dur" || value.kind === "hybride";
  const canvas = value.kind === "tentes" || value.kind === "hybride";
  return (
    <>
      {hard && <BuildingTiles value={value.building} onChange={(building) => set({ building })} />}
      <div className={`grid grid-cols-1 items-start gap-5 ${canvas ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {value.kind === "hybride" && <Stepper label={s.hard_places} value={value.hardCapacity} onChange={(hardCapacity) => set({ hardCapacity })} min={1} step={10} presets={[100, 300, 500]} />}
        {canvas && (
          <>
            <Stepper label={s.tents} value={value.tents} onChange={(tents) => set({ tents })} min={1} presets={[10, 20, 50, 100]} />
            <Stepper label={s.per_tent} value={value.perTent} onChange={(perTent) => set({ perTent })} min={1} presets={[4, 5, 6, 8]} />
          </>
        )}
        {!canvas && <Stepper label={m.resp.s_capacity} value={value.capacity} onChange={(capacity) => set({ capacity })} min={value.kind ? 1 : 0} step={10} presets={[100, 300, 500, 1000]} />}
        {canvas && (
          <p className={`flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg border border-dashed border-line-strong px-3 py-1.5 ${value.kind === "hybride" ? "sm:col-span-3" : "sm:mt-[1.4rem]"}`}>
            <span className="text-xs text-fg-2">{s.derived}</span>
            <span className="flex items-baseline gap-2">
              {value.kind === "hybride" && <span dir="ltr" className="font-mono text-xs tabular-nums text-fg-3">{`${n(value.hardCapacity)} + ${n(value.tents)} × ${n(value.perTent)} =`}</span>}
              <span className="font-mono text-lg font-semibold tabular-nums text-sec">{n(placesOf(value))}</span>
            </span>
          </p>
        )}
      </div>
    </>
  );
}

/** Ce qu'un plan composé donne : sa vignette, son type, ses places, et de quoi le reprendre ou le quitter. */
export function ComposedPlan({ layout, actions }: { layout: LayoutDraft; actions?: ReactNode }) {
  const m = useModules();
  const q = m.composeur;
  const name = useKindName();
  const { n } = useFormat();
  const totals = useMemo(() => layoutTotals(layout.parts), [layout]);
  const inks = useMemo(() => drawPlan(planShelter(withLayout(blankConfig(), layout)), 0), [layout]);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
      <svg aria-hidden viewBox={`${-layout.w / 2} ${-layout.d / 2} ${layout.w} ${layout.d}`} className="h-24 w-32 shrink-0 rounded-lg border border-line bg-surface">
        <PlanInk inks={inks} tier={0} />
      </svg>
      <div className="min-w-0 flex-1 basis-48">
        {totals.kind && (
          <p className="flex items-center gap-2 text-[13px] font-semibold text-fg">
            <Insignia size="xs" code={m.entites.ab.family[totals.kind].code} title={name(totals.kind)} />
            {name(totals.kind)}
          </p>
        )}
        <p className="mt-1 text-xs leading-snug text-fg-2">{tpl(q.from_plan, { places: n(totals.beds), n: n(layout.parts.length) })}</p>
        {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function PlanButton({ onClick, composed }: { onClick: () => void; composed: boolean }) {
  const q = useModules().composeur;
  return (
    <button type="button" className="btn-secondaire px-3 py-1.5 text-[13px] max-lg:min-h-[44px]" onClick={onClick}>
      <Icon path={UI_ICONS.edit} size={14} />
      {composed ? q.edit : q.open}
    </button>
  );
}
