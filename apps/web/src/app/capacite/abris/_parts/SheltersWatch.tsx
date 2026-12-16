"use client";

// ============================================================================
// Abris — points de vigilance du réseau d'hébergement
//
// Trois chiffres de planification pour tout le réseau (eau à fournir chaque
// jour, latrines nécessaires, abris sous-encadrés), puis les abris à
// regarder d'abord : saturés, en rupture, ou dont l'encadrement déclaré ne
// suit pas les hébergés. Les règles sont celles de la fiche d'un abri
// (`lib/entites.ts`), écrites sous les chiffres.
// ============================================================================

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill } from "@/components/ui/Pill";
import { EtatAppro } from "@/components/opsnet/OpsnetParts";
import { shelterReading, type Niveau } from "@/lib/entites";
import type { Shelter } from "@/lib/data/modules";

const POIDS: Record<Niveau, number> = { ok: 0, tendu: 1, critique: 2 };
const TON = { ok: "green", tendu: "amber", critique: "red" } as const;
const APPRO: Record<Shelter["supplies"], number> = { ok: 0, low: 1, critical: 2 };

export function SheltersWatch({ shelters, onOpen }: { shelters: readonly Shelter[]; onOpen: (id: string) => void }) {
  const mo = useModules();
  const e = mo.entites;
  const { n, pct } = useFormat();

  const lecture = useMemo(() => {
    const rows = shelters.map((s) => ({ s, r: shelterReading(s) }));
    const water = rows.reduce((a, x) => a + x.r.waterM3, 0);
    const toilets = rows.reduce((a, x) => a + x.r.toilets, 0);
    const understaffed = rows.filter((x) => x.r.staffing.level !== "ok").length;
    const score = (x: (typeof rows)[number]) => POIDS[x.r.occupancy] + POIDS[x.r.staffing.level] + APPRO[x.s.supplies];
    const watch = rows
      .filter((x) => score(x) > 0)
      .sort((a, b) => score(b) - score(a) || b.r.pct - a.r.pct)
      .slice(0, 6);
    return { water: Math.round(water * 10) / 10, toilets, understaffed, watch };
  }, [shelters]);

  return (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="abris-vigilance">
      <h2 id="abris-vigilance" className="text-sm font-semibold text-fg">{e.reading}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <p className="text-xs text-fg-2">{e.overview_water}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-fg">{tpl(e.water_value, { v: n(lecture.water, { maximumFractionDigits: 1 }) })}</p>
          <p className="mt-0.5 text-[11px] text-fg-3">{e.water_rule}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <p className="text-xs text-fg-2">{e.toilets}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-fg">{tpl(e.toilets_value, { n: n(lecture.toilets) })}</p>
          <p className="mt-0.5 text-[11px] text-fg-3">{e.toilets_rule}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <p className="text-xs text-fg-2">{e.overview_staffing}</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums ${lecture.understaffed > 0 ? "text-amber-800 dark:text-amber-400" : "text-fg"}`}>{n(lecture.understaffed)}</p>
          <p className="mt-0.5 text-[11px] text-fg-3">{e.staffing_rule}</p>
        </div>
      </div>

      {lecture.watch.length > 0 && (
        <ul className="flex flex-col">
          {lecture.watch.map(({ s, r }) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line/60 py-2 last:border-b-0">
              <button
                type="button"
                className="min-h-[44px] min-w-0 flex-1 text-start text-sm font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline md:min-h-0"
                aria-label={tpl(e.open_record, { nom: s.nom })}
                onClick={() => onOpen(s.id)}
              >
                <bdi>{s.nom}</bdi>
                <span className="ms-1.5 text-xs font-normal text-fg-2"><bdi>{s.ville}</bdi></span>
              </button>
              <span className="text-xs tabular-nums text-fg-2">{`${e.col_occupancy} ${pct(r.pct)}`}</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-fg-2">
                {e.col_supplies}
                <EtatAppro niveau={s.supplies} />
              </span>
              {s.occupants > 0 && (
                <Pill
                  tone={TON[r.staffing.level]}
                  label={`${e.staffing} · ${r.staffing.ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(r.staffing.ratio) })}`}
                  size="sm"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
