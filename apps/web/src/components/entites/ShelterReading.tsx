"use client";

// ============================================================================
// IRIS — la situation d'un abri (volet « Situation » de sa fiche)
//
// Ce qu'un responsable de site regarde d'abord : ce qu'il faut livrer et
// tenir aujourd'hui (eau, repas, latrines, encadrement), chaque chiffre avec
// sa règle ; QUI est hébergé (une barre par âge : les enfants et les aînés
// d'abord, ce sont eux qu'on protège) ; et ce que la fiche déclare manquer.
// L'encadrement vient de la liste nominative quand elle est complète : qui
// est EN POSTE, pas qui est inscrit.
// ============================================================================

import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SIGNAL_FILL, SIGNAL_TEXT } from "@/components/console";
import { NeedsGrid, useNeedCells } from "@/components/abris/NeedsGrid";
import { CapacityBar, CapacityLegend } from "@/components/abris/CapacityBar";
import { useBarLabel } from "@/components/abris/CapacityBoard";
import { NIVEAU_SIGNAL, SUPPLY_SIGNAL } from "@/components/abris/signals";
import { shelterCensus, shelterNeeds, shelterReading } from "@/lib/entites";
import { shelterPosition } from "@/lib/ai/opsnetAffecteur";
import type { MemberView } from "@/lib/roster";
import type { Shelter } from "@/lib/data/modules";
import { shelterNeedsText } from "@/lib/shelter-needs";

export function ShelterReading({ shelter, named }: { shelter: Shelter; named: readonly MemberView[] | null }) {
  const t = useDict();
  const mo = useModules();
  const e = mo.entites;
  const a = e.ab;
  const { n, pct } = useFormat();
  const cities = useArgos((s) => s.cities);
  const barLabel = useBarLabel();
  const r = shelterReading(shelter, named);
  const needs = shelterNeeds(shelter.occupants, r.staff);
  const ratio = shelter.occupants <= 0 ? e.staffing_empty : r.staffing.ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(r.staffing.ratio) });
  const cells = useNeedCells(needs, { site: { staff: r.staff, signal: NIVEAU_SIGNAL[r.staffing.level], ratio } });
  const census = shelterCensus(shelter);
  const supply = SUPPLY_SIGNAL[shelter.supplies];
  const supplyLabel = { ok: mo.shelters.sup_ok, low: mo.shelters.sup_low, critical: mo.shelters.sup_critical }[shelter.supplies];
  const declared = shelterNeedsText(shelter, mo.console.needs.items);
  const share = (v: number) => (shelter.occupants > 0 ? pct(Math.round((100 * v) / shelter.occupants)) : undefined);
  const ll = shelterPosition(shelter, cities);

  return (
    <div className="flex flex-col gap-4">
      {/* --- besoins du jour ------------------------------------------------ */}
      <section aria-labelledby={`besoins-${shelter.id}`} className="carte overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-3 sm:px-5">
          <h3 id={`besoins-${shelter.id}`} className="text-[13px] font-semibold tracking-tight text-fg">
            {a.needs_title}
          </h3>
          <p className="text-xs tabular-nums text-fg-3">{tpl(a.needs_scope_site, { n: n(shelter.occupants) })}</p>
        </div>
        <NeedsGrid cells={cells} />
        <p className="border-t border-line px-4 py-2 text-[11px] leading-snug text-fg-3 sm:px-5">
          {tpl(r.staffSource === "named" ? e.staff_named : e.staff_declared, { n: n(r.staff) })}
          {r.staffSource === "declared" && r.listed > 0 && <> · {tpl(e.staff_partial, { k: n(r.listed) })}</>}
          {" · "}
          {e.reading_hint}
        </p>
      </section>

      {/* --- qui est hébergé ------------------------------------------------ */}
      <section aria-labelledby={`ages-${shelter.id}`} className="carte flex flex-col gap-3 p-4 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 id={`ages-${shelter.id}`} className="text-[13px] font-semibold tracking-tight text-fg">
            {a.people_title}
          </h3>
          <p className="text-xs tabular-nums text-fg-3">{tpl(a.board_occ, { o: n(shelter.occupants), c: n(shelter.capacity) })}</p>
        </div>
        <CapacityBar capacity={shelter.capacity} census={census} size="lg" label={barLabel(shelter, census)} />
        <CapacityLegend
          items={[
            ...(census.counted
              ? [
                  { key: "children" as const, label: t.ops_children, value: n(census.children), share: share(census.children) },
                  { key: "adults" as const, label: t.ops_adults, value: n(census.adults), share: share(census.adults) },
                  { key: "elderly" as const, label: t.ops_elderly, value: n(census.elderly), share: share(census.elderly) },
                ]
              : []),
            ...(census.unknown > 0 ? [{ key: "unknown" as const, label: a.legend_unknown, value: n(census.unknown), share: share(census.unknown) }] : []),
            { key: "free" as const, label: a.legend_free, value: n(r.placesLeft) },
          ].map(({ share: s, ...it }) => ({ ...it, sub: s }))}
        />
        {!census.counted && shelter.occupants > 0 ? (
          <p className="text-xs text-fg-3">{tpl(a.people_none, { n: n(shelter.occupants) })}</p>
        ) : census.unknown > 0 ? (
          <p className="text-xs text-fg-3">{tpl(a.people_partial, { n: n(census.unknown) })}</p>
        ) : null}
      </section>

      {/* --- ravitaillement et position ------------------------------------- */}
      <section aria-labelledby={`appro-${shelter.id}`} className="carte grid gap-x-6 gap-y-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:px-5">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={`appro-${shelter.id}`} className="surtitre">
            {a.supply_title}
          </h3>
          <p className={`inline-flex items-center gap-2 text-sm font-semibold ${SIGNAL_TEXT[supply]}`}>
            <span aria-hidden className={`h-2 w-2 rounded-full ${SIGNAL_FILL[supply]}`} />
            {supplyLabel}
          </p>
          <p dir="auto" className="text-[13px] text-fg-2 [text-align:match-parent]">
            {declared || <span className="text-fg-3">{a.declared_none}</span>}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="surtitre">{a.position}</p>
          <p className="text-[13px] text-fg-2">
            {ll ? (
              <>
                {t.ops_pos_from_city}{" "}
                <span className="font-mono tabular-nums" dir="ltr">
                  {ll[1].toFixed(3)}, {ll[0].toFixed(3)}
                </span>
              </>
            ) : (
              <span className="text-fg-3">{t.ops_pos_unresolved}</span>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}
