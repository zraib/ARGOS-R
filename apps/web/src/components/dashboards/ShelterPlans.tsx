"use client";

// ============================================================================
// IRIS — les abris vus de dessus, côte à côte
//
// Le plan de site de chaque fiche (celui de la maquette 3D, ADR 0038), rempli
// de ses places prises : un camp de cent tentes et une école ne se remplissent
// pas pareil, et cela se voit avant de se lire. Le chiffre est écrit dessous.
// À plat et non en 3D : une scène par vignette prendrait autant de contextes
// graphiques. Un clic ouvre la maquette de l'abri.
// ============================================================================

import Link from "next/link";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF } from "@/lib/nav";
import { configOf } from "@/lib/maquette";
import type { ShelterRow } from "@/lib/dashboards/abris";
import { SIGNAL_TEXT } from "@/components/console/signal";
import { NIVEAU_SIGNAL } from "@/components/abris/signals";
import { PlanSvg } from "@/components/abris/maquette/PlanSvg";
import { useSitePlan } from "@/components/abris/maquette/useSitePlan";
import { useTypologie } from "@/components/opsnet/OpsnetParts";
import { DashPanel } from "@/components/dashboards/DashPanel";

/** Au-delà, la page devient une galerie : les plus urgents seulement, les autres sont dans l'onglet du réseau. */
const SHOWN = 6;

export function ShelterPlans({ rows, className }: { rows: readonly ShelterRow[]; className?: string }) {
  const m = useModules();
  const a = m.tableaux.ab.plans;
  const { n } = useFormat();
  const shown = rows.slice(0, SHOWN);
  return (
    <DashPanel
      title={a.title}
      className={className}
      insight={rows.length > SHOWN ? `${a.insight} ${tpl(a.shown, { n: n(SHOWN), total: n(rows.length) })}` : a.insight}
      empty={rows.length === 0 && a.empty}
    >
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((r) => <PlanCard key={r.shelter.id} row={r} />)}
      </ul>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
        <li className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-3.5 rounded-[3px] bg-sec" />{m.maquette.legend_used}</li>
        <li className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-3.5 rounded-[3px] border border-line-strong bg-surface-3" />{m.maquette.legend_free}</li>
      </ul>
    </DashPanel>
  );
}

function PlanCard({ row: { shelter, reading } }: { row: ShelterRow }) {
  const m = useModules();
  const a = m.tableaux.ab.plans;
  const { n, pct } = useFormat();
  const typologie = useTypologie()(shelter);
  const plan = useSitePlan(configOf(shelter, { staff: reading.staff }));
  return (
    <li className="min-w-0">
      <Link
        href={`${HREF.shelters}?abri=${encodeURIComponent(shelter.id)}&volet=3d`}
        aria-label={tpl(a.open, { name: shelter.nom })}
        className="group flex h-full flex-col overflow-hidden rounded-lg border border-line transition-colors hover:border-sec/60 focus-visible:outline focus-visible:outline-2"
      >
        <span className="block h-40 bg-surface-2 p-2">
          <PlanSvg plan={plan} reading="occupancy" level={0} selected={null} />
        </span>
        <span className="flex flex-1 items-start justify-between gap-3 border-t border-line px-3 py-2">
          <span className="min-w-0">
            <span dir="auto" className="line-clamp-2 text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{shelter.nom}</span>
            {typologie && <span className="block truncate text-[11px] text-fg-3">{typologie}</span>}
          </span>
          <span className="shrink-0 text-end">
            <span className={`block text-[13px] font-semibold tabular-nums ${SIGNAL_TEXT[NIVEAU_SIGNAL[reading.occupancy]]}`}>{pct(reading.pct)}</span>
            <span className="block text-[11px] tabular-nums text-fg-3">{tpl(a.count, { n: n(shelter.occupants), c: n(shelter.capacity) })}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}
