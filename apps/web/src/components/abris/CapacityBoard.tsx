"use client";

// ============================================================================
// IRIS — Abris : le tableau de capacité (présentation « Liste »)
//
// Une ligne par abri, du plus plein au plus libre. Au centre, une barre dont
// la longueur est la capacité de l'abri et le plein ses hébergés par âge ;
// les places libres restent en pointillés. À droite, ce qu'on vérifie
// ensuite : occupation, ravitaillement, encadrement. Toute la ligne ouvre la
// fiche.
// ============================================================================

import { useModules, useDict } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Insignia, SIGNAL_EDGE, SIGNAL_FILL, SIGNAL_TEXT } from "@/components/console";
import { CapacityBar, CapacityLegend, type AgePart } from "@/components/abris/CapacityBar";
import { NIVEAU_SIGNAL, SUPPLY_SIGNAL } from "@/components/abris/signals";
import { byOccupancy, shelterCensus, shelterFamily, shelterReading, type ShelterCensus } from "@/lib/entites";
import type { Shelter } from "@/lib/data/modules";
import { shelterNeedsText } from "@/lib/shelter-needs";

/** Le libellé accessible d'une barre : chaque part en toutes lettres. */
export function useBarLabel(): (s: { occupants: number; capacity: number }, c: ShelterCensus) => string {
  const t = useDict();
  const a = useModules().entites.ab;
  const { n } = useFormat();
  return (s, c) => {
    const names: Record<AgePart, string> = { children: t.ops_children, adults: t.ops_adults, elderly: t.ops_elderly, unknown: a.legend_unknown };
    const parts = (["children", "adults", "elderly", "unknown"] as const)
      .filter((k) => c[k] > 0)
      .map((k) => `${names[k]} ${n(c[k])}`)
      .join(", ");
    return tpl(a.board_aria, { o: n(s.occupants), c: n(s.capacity), parts: parts || "—", f: n(Math.max(0, s.capacity - s.occupants)) });
  };
}

export function CapacityBoard({ shelters, onOpen }: { shelters: readonly Shelter[]; onOpen: (id: string) => void }) {
  const t = useDict();
  const mo = useModules();
  const e = mo.entites;
  const a = e.ab;
  const { n, pct } = useFormat();
  const barLabel = useBarLabel();
  const rows = byOccupancy(shelters);
  const max = Math.max(1, ...rows.map((s) => Math.max(s.capacity, s.occupants)));
  const supplyLabel = { ok: mo.shelters.sup_ok, low: mo.shelters.sup_low, critical: mo.shelters.sup_critical };
  const anyUnknown = rows.some((s) => shelterCensus(s).unknown > 0);

  return (
    <section aria-labelledby="abris-tableau" className="carte overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="abris-tableau" className="text-[13px] font-semibold tracking-tight text-fg">
            {a.board_title}
          </h2>
          <p className="text-[11px] text-fg-3">{a.board_hint}</p>
        </div>
        <CapacityLegend
          items={[
            { key: "children", label: t.ops_children },
            { key: "adults", label: t.ops_adults },
            { key: "elderly", label: t.ops_elderly },
            ...(anyUnknown ? [{ key: "unknown" as const, label: a.legend_unknown }] : []),
            { key: "free", label: a.legend_free },
          ]}
        />
      </div>

      {/* En-têtes de colonnes (écran large) : la ligne se lit comme un tableau sans en être un. */}
      <div aria-hidden className="hidden grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)_7.5rem_8rem_6.5rem] gap-4 border-b border-line px-5 py-2 md:grid">
        <span className="surtitre">{e.col_shelter}</span>
        <span className="surtitre">{a.fact_capacity}</span>
        <span className="surtitre text-end">{e.col_occupancy}</span>
        <span className="surtitre">{e.col_supplies}</span>
        <span className="surtitre text-end">{e.col_staffing}</span>
      </div>

      <ul className="divide-y divide-line">
        {rows.map((s) => {
          const r = shelterReading(s);
          const c = shelterCensus(s);
          const sat = NIVEAU_SIGNAL[r.occupancy];
          const staffSig = NIVEAU_SIGNAL[r.staffing.level];
          const ratio = s.occupants <= 0 ? "—" : r.staffing.ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(r.staffing.ratio) });
          return (
            <li
              key={s.id}
              className="group relative grid grid-cols-1 gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-surface-2 sm:px-5 md:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)_7.5rem_8rem_6.5rem] md:items-center"
            >
              <span aria-hidden className={`absolute inset-y-0 start-0 w-[3px] ${SIGNAL_EDGE[sat]}`} />
              <div className="min-w-0">
                <p className="flex items-center gap-2">
                  <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${SIGNAL_FILL[sat]}`} />
                  <span className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${SIGNAL_TEXT[sat]}`}>{a.saturation[r.occupancy]}</span>
                  <span dir="ltr" className="font-mono text-[11px] text-fg-3">
                    {s.id}
                  </span>
                  {shelterFamily(s) !== "unknown" && <Insignia size="xs" code={a.family[shelterFamily(s)].code} title={a.family[shelterFamily(s)].long} />}
                </p>
                <h3 className="mt-0.5 truncate text-[14px] font-semibold leading-snug text-fg">
                  <button
                    type="button"
                    onClick={() => onOpen(s.id)}
                    aria-label={tpl(mo.console.open_record, { name: s.nom })}
                    className="text-start outline-none after:absolute after:inset-0 focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]"
                  >
                    <span dir="auto">{s.nom}</span>
                  </button>
                </h3>
                <p dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">
                  {s.ville}
                </p>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                <CapacityBar capacity={s.capacity} census={c} scale={Math.max(s.capacity, s.occupants) / max} label={barLabel(s, c)} />
                <p className="text-[11px] tabular-nums text-fg-3">
                  {tpl(a.board_occ, { o: n(s.occupants), c: n(s.capacity) })}
                  {c.counted && c.children > 0 && (
                    <>
                      {" · "}
                      {t.ops_children} <span className="font-semibold text-fg-2">{n(c.children)}</span>
                    </>
                  )}
                </p>
              </div>

              {/* Au téléphone, les trois chiffres de droite tiennent sur une ligne. */}
              <div className="grid grid-cols-3 gap-3 md:contents">
                <div className="min-w-0 md:text-end">
                  <p className="text-[11px] text-fg-3 md:hidden">{e.col_occupancy}</p>
                  <p className={`text-[15px] font-semibold tabular-nums ${SIGNAL_TEXT[sat]}`}>{pct(r.pct)}</p>
                  <p className="text-[11px] tabular-nums text-fg-3">{tpl(a.free_n, { n: n(r.placesLeft) })}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-fg-3 md:hidden">{e.col_supplies}</p>
                  <p className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${SIGNAL_TEXT[SUPPLY_SIGNAL[s.supplies]]}`}>
                    <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${SIGNAL_FILL[SUPPLY_SIGNAL[s.supplies]]}`} />
                    {supplyLabel[s.supplies]}
                  </p>
                  {s.supplies !== "ok" && shelterNeedsText(s, mo.console.needs.items) && (
                    <p dir="auto" className="truncate text-[11px] text-fg-3 [text-align:match-parent]" title={shelterNeedsText(s, mo.console.needs.items)}>
                      {shelterNeedsText(s, mo.console.needs.items)}
                    </p>
                  )}
                </div>
                <div className="min-w-0 md:text-end">
                  <p className="text-[11px] text-fg-3 md:hidden">{e.col_staffing}</p>
                  <p className={`text-[13px] font-semibold tabular-nums ${SIGNAL_TEXT[staffSig]}`}>{ratio}</p>
                  <p className="text-[11px] text-fg-3">{e.level[r.staffing.level]}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
