"use client";

// Essayer une autre configuration sans toucher à la fiche : la maquette et
// l'inventaire suivent, l'inventaire rappelle les chiffres de la fiche à côté.

import { useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ChoiceTiles, Stepper } from "@/components/console";
import { FAMILY_ICON } from "@/components/abris/signals";
import type { ShelterKind } from "@/lib/data/modules";
import type { ShelterBuilding, SiteDraft } from "@/lib/maquette";

const BUILDINGS: readonly ShelterBuilding[] = ["dedie", "ecole", "college", "lycee", "autre"];

export function SimulationPanel({ draft, onChange, onKind, onReset, changed }: { draft: SiteDraft; onChange: (patch: Partial<SiteDraft>) => void; onKind: (kind: ShelterKind) => void; onReset: () => void; changed: boolean }) {
  const mo = useModules();
  const q = mo.maquette;
  const { n } = useFormat();
  const fam = mo.entites.ab.family;
  const camp = draft.kind === "tentes";
  const hybrid = draft.kind === "hybride";
  const tented = (draft.tents ?? 0) * (draft.perTent ?? 0);
  const places = camp ? tented : hybrid ? tented + (draft.hardCapacity ?? 0) : draft.capacity;
  const names = { dur: mo.shelters.kind_hard, tentes: mo.shelters.kind_tent, hybride: mo.shelters.kind_hybrid };
  return (
    <section aria-labelledby="maquette-essai" className="flex flex-col gap-4 border-b border-line bg-surface-2/50 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h3 id="maquette-essai" className="text-[13px] font-semibold tracking-tight text-fg">
            {q.sim_title}
          </h3>
          <p className="text-xs text-fg-3">{q.sim_hint}</p>
        </div>
        <button type="button" className="btn-discret px-2 py-1.5 text-xs max-lg:min-h-[44px]" onClick={onReset} disabled={!changed}>
          <Icon path={UI_ICONS.refresh} size={13} />
          {q.sim_reset}
        </button>
      </div>
      <ChoiceTiles
        label={mo.shelters.kind}
        compact
        columns="grid-cols-1 sm:grid-cols-3"
        tiles={(["dur", "tentes", "hybride"] as const).map((v) => ({ value: v, code: fam[v].code, icon: FAMILY_ICON[v], title: names[v] }))}
        value={draft.kind ?? ""}
        onChange={onKind}
      />
      {(draft.kind === "dur" || hybrid) && (
        <ChoiceTiles
          label={mo.shelters.building}
          compact
          columns="grid-cols-2 sm:grid-cols-3 xl:grid-cols-5"
          tiles={BUILDINGS.map((b) => ({ value: b, title: mo.shelters[`b_${b}` as const] }))}
          value={draft.building ?? "autre"}
          onChange={(building) => onChange({ building })}
        />
      )}
      <div className={`grid grid-cols-1 items-start gap-4 sm:grid-cols-2 ${hybrid ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        {hybrid && <Stepper label={mo.shelters.hard_places} value={draft.hardCapacity ?? 1} onChange={(hardCapacity) => onChange({ hardCapacity })} min={1} max={20000} step={10} presets={[100, 200, 300]} />}
        {camp || hybrid ? (
          <>
            <Stepper label={mo.shelters.tents} value={draft.tents ?? 1} onChange={(tents) => onChange({ tents })} min={1} max={5000} presets={[20, 50, 100, 200]} />
            <Stepper label={mo.shelters.per_tent} value={draft.perTent ?? 6} onChange={(perTent) => onChange({ perTent })} min={1} max={100} presets={[5, 6, 10, 50]} />
          </>
        ) : (
          <Stepper label={mo.maquette.i_places} value={draft.capacity} onChange={(capacity) => onChange({ capacity })} min={1} max={20000} step={10} presets={[100, 300, 500, 1000]} />
        )}
        <Stepper label={`${q.sim_occupants} / ${n(places)}`} value={draft.occupants} onChange={(occupants) => onChange({ occupants })} min={0} max={20000} step={10} />
      </div>
    </section>
  );
}
