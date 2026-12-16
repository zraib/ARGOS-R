"use client";

// ============================================================================
// IRIS — besoins du jour d'un abri ou du réseau
//
// Ce qu'il faut livrer et tenir chaque jour : eau, repas, latrines,
// encadrement. Chaque chiffre porte sa règle en petit dessous (Sphère, ou le
// repère de la station quand Sphère ne fixe rien) : un chiffre sans sa règle
// ne se discute pas, et un planificateur doit pouvoir le refaire à la main.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SIGNAL_TEXT, type Signal } from "@/components/console";
import type { ShelterNeeds } from "@/lib/entites";

export interface NeedCell {
  key: string;
  label: string;
  value: string;
  /** Unité ou précision (« par jour », « au minimum »). */
  unit?: string;
  rule: string;
  signal?: Signal;
}

export function NeedsGrid({ cells }: { cells: NeedCell[] }) {
  return (
    <dl className="grid grid-cols-2 lg:grid-cols-4">
      {cells.map((c, i) => (
        <div
          key={c.key}
          className={`flex min-w-0 flex-col gap-1 px-4 py-3 sm:px-5 ${i > 0 ? "lg:border-s lg:border-line" : ""} ${i % 2 === 1 ? "max-lg:border-s max-lg:border-line" : ""} ${i < 2 ? "max-lg:border-b max-lg:border-line" : ""}`}
        >
          <dt className="surtitre">{c.label}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-1.5">
            <span className={`text-xl font-semibold leading-none tracking-tight tabular-nums ${c.signal ? SIGNAL_TEXT[c.signal] : "text-fg"}`}>{c.value}</span>
            {c.unit && <span className="text-xs text-fg-3">{c.unit}</span>}
          </dd>
          <dd className="text-[11px] leading-snug text-fg-3">{c.rule}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Les quatre cellules des besoins du jour. `site` : la règle d'encadrement d'un seul abri, pas celle du réseau. */
export function useNeedCells(needs: ShelterNeeds, opts: { site?: { staff: number; signal: Signal; ratio: string } } = {}): NeedCell[] {
  const mo = useModules();
  const e = mo.entites;
  const a = e.ab;
  const { n } = useFormat();
  return [
    { key: "water", label: a.need_water, value: tpl(a.need_water_value, { v: n(needs.waterM3, { maximumFractionDigits: 1 }) }), unit: a.per_day, rule: e.water_rule },
    { key: "meals", label: a.need_meals, value: n(needs.meals), unit: a.per_day, rule: a.need_meals_rule },
    { key: "toilets", label: a.need_toilets, value: n(needs.toilets), unit: a.at_least, rule: e.toilets_rule },
    opts.site
      ? {
          key: "staff",
          label: a.stat_staffing,
          value: opts.site.ratio,
          unit: tpl(a.staff_line, { s: n(opts.site.staff), n: n(needs.staffNeeded) }),
          rule: a.need_staff_site_rule,
          signal: opts.site.signal,
        }
      : {
          key: "staff",
          label: a.need_staff,
          value: n(needs.staffShort),
          rule: a.need_staff_rule,
          signal: needs.staffShort > 0 ? "warn" : "ok",
        },
  ];
}
