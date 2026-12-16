"use client";

// ============================================================================
// IRIS — lecture opérationnelle d'un abri
//
// Ce qu'un responsable de site regarde d'abord : combien de places restent,
// si l'encadrement suit le nombre d'hébergés, et ce qu'il faut fournir chaque
// jour (eau, latrines) d'après les normes minimales Sphère. Les repères sont
// écrits sous les chiffres : un chiffre sans sa règle ne se discute pas.
// ============================================================================

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill } from "@/components/ui/Pill";
import { SHELTER_RULES, shelterReading, type Niveau } from "@/lib/entites";
import { ETAT_TEXTE, EtatAppro, Mesure } from "@/components/opsnet/OpsnetParts";
import type { MemberView } from "@/lib/roster";
import type { Shelter } from "@/lib/data/modules";

const TON: Record<Niveau, "green" | "amber" | "red"> = { ok: "green", tendu: "amber", critique: "red" };

function Bloc({ label, children, sous }: { label: string; children: ReactNode; sous?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <p className="text-xs text-fg-2">{label}</p>
      <div className="text-lg font-semibold leading-tight tabular-nums text-fg">{children}</div>
      {sous && <div className="text-[11px] leading-snug text-fg-3">{sous}</div>}
    </div>
  );
}

export function ShelterReading({ shelter, named }: { shelter: Shelter; named: readonly MemberView[] | null }) {
  const mo = useModules();
  const e = mo.entites;
  const t = mo.capacite;
  const { n, pct } = useFormat();
  const r = shelterReading(shelter, named);
  const ratio = r.staffing.ratio;

  return (
    <section aria-labelledby={`lecture-${shelter.id}`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`lecture-${shelter.id}`} className="surtitre">{e.reading}</h3>
        <p className="text-[11px] text-fg-3">{e.reading_hint}</p>
      </div>
      <Mesure
        label={mo.resp.s_occupancy}
        value={tpl(t.occupancy_line, { o: n(shelter.occupants), c: n(shelter.capacity), p: pct(r.pct) })}
        pct={Math.min(100, r.pct)}
        etat={r.occupancy}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Bloc label={e.places_left} sous={tpl(e.places_of, { c: n(shelter.capacity) })}>
          {n(r.placesLeft)}
        </Bloc>
        <Bloc label={mo.resp.s_supplies} sous={<span dir="auto">{shelter.needs.trim() || "—"}</span>}>
          <EtatAppro niveau={shelter.supplies} />
        </Bloc>
        <Bloc
          label={e.staffing}
          sous={
            <>
              <span className="block">{tpl(r.staffSource === "named" ? e.staff_named : e.staff_declared, { n: n(r.staff) })}</span>
              {r.staffSource === "declared" && r.listed > 0 && <span className="block">{tpl(e.staff_partial, { k: n(r.listed) })}</span>}
              {r.staffing.needed > 0 && <span className="block">{tpl(e.staffing_need, { n: n(r.staffing.needed), r: n(SHELTER_RULES.peoplePerStaffOk) })}</span>}
            </>
          }
        >
          <span className="flex flex-wrap items-center gap-2">
            <span className={ETAT_TEXTE[r.staffing.level]}>
              {shelter.occupants <= 0 ? e.staffing_empty : ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(ratio) })}
            </span>
            <Pill tone={TON[r.staffing.level]} label={e.level[r.staffing.level]} size="sm" />
          </span>
        </Bloc>
        <Bloc label={e.water} sous={e.water_rule}>
          {tpl(e.water_value, { v: n(r.waterM3, { maximumFractionDigits: 1 }) })}
        </Bloc>
        <Bloc label={e.toilets} sous={e.toilets_rule}>
          {tpl(e.toilets_value, { n: n(r.toilets) })}
        </Bloc>
      </div>
      <p className="text-[11px] leading-snug text-fg-3">{e.staffing_rule}</p>
    </section>
  );
}
