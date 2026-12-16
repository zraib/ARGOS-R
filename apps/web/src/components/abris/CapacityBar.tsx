"use client";

// ============================================================================
// IRIS — barre de capacité d'un abri
//
// Une seule barre dit trois choses : sa LONGUEUR est la capacité de l'abri
// (rapportée au plus grand abri affiché), son PLEIN les hébergés par âge
// (enfants, adultes, aînés, et ceux qui restent à recenser), ses POINTILLÉS
// les places encore libres. On compare ainsi d'un coup d'œil un stade de 800
// places presque plein et un foyer de 250 places plein.
//
// Les âges ne sont PAS des états : ils ne prennent ni vert, ni ambre, ni
// rouge. Les publics vulnérables portent la couleur (enfants à l'or de la
// série principale, aînés au bleu), les adultes restent neutres ; ce qui n'est
// pas encore recensé est hachuré. Chaque part est aussi écrite (légende,
// libellé accessible) : la couleur ne porte jamais seule.
// ============================================================================

import type { CSSProperties } from "react";
import { SERIE } from "@/components/charts/palette";
import type { ShelterCensus } from "@/lib/entites";

export type AgePart = "children" | "adults" | "elderly" | "unknown";

/** Remplissage de chaque part (styles en ligne : une couleur de série n'est pas une classe). */
export const AGE_STYLE: Record<AgePart, CSSProperties> = {
  children: { backgroundColor: SERIE.accent },
  adults: { backgroundColor: SERIE.neutre },
  elderly: { backgroundColor: SERIE.info },
  unknown: {
    backgroundImage: `repeating-linear-gradient(135deg, ${SERIE.neutre} 0 2px, transparent 2px 5px)`,
  },
};

export const AGE_PARTS: readonly AgePart[] = ["children", "adults", "elderly", "unknown"];

export function CapacityBar({
  capacity,
  census,
  scale = 1,
  size = "md",
  label,
}: {
  capacity: number;
  census: ShelterCensus;
  /** Longueur de la barre, de 0 à 1, rapportée à la piste (capacité / plus grande capacité affichée). */
  scale?: number;
  size?: "sm" | "md" | "lg";
  /** Libellé accessible : les parts écrites en toutes lettres. */
  label: string;
}) {
  const occupied = census.children + census.adults + census.elderly + census.unknown;
  // Une capacité nulle ne fait pas disparaître les hébergés : la barre se mesure alors à eux.
  const base = Math.max(capacity, occupied, 1);
  const width = `${Math.max(6, Math.min(1, Math.max(0, scale)) * 100)}%`;
  const h = size === "lg" ? "h-5" : size === "sm" ? "h-2.5" : "h-3.5";
  const free = Math.max(0, base - occupied);
  return (
    <div className="flex w-full items-center">
      <div role="img" aria-label={label} className={`flex ${h} overflow-hidden rounded-[4px]`} style={{ width }}>
        {AGE_PARTS.map((p) =>
          census[p] > 0 ? (
            <span key={p} className="h-full border-e border-surface last:border-e-0" style={{ ...AGE_STYLE[p], width: `${(100 * census[p]) / base}%` }} />
          ) : null,
        )}
        {free > 0 && (
          <span
            className="h-full rounded-e-[4px] border border-dashed border-line-strong bg-surface-2/40"
            style={{ width: `${(100 * free) / base}%`, minWidth: 2 }}
          />
        )}
      </div>
    </div>
  );
}

/** La légende des parts : une pastille, un libellé, et le chiffre quand on le donne. */
export function CapacityLegend({
  items,
  className = "",
}: {
  items: { key: AgePart | "free"; label: string; value?: string; sub?: string }[];
  className?: string;
}) {
  return (
    <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-2 ${className}`}>
      {items.map((it) => (
        <li key={it.key} className="inline-flex items-center gap-1.5">
          {it.key === "free" ? (
            <span aria-hidden className="h-2.5 w-3.5 shrink-0 rounded-[3px] border border-dashed border-line-strong" />
          ) : (
            <span aria-hidden className="h-2.5 w-3.5 shrink-0 rounded-[3px]" style={AGE_STYLE[it.key]} />
          )}
          <span>{it.label}</span>
          {it.value !== undefined && <span className="font-semibold tabular-nums text-fg">{it.value}</span>}
          {it.sub && <span className="tabular-nums text-fg-3">{it.sub}</span>}
        </li>
      ))}
    </ul>
  );
}
