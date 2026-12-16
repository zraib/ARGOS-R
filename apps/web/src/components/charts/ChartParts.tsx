"use client";

// ============================================================================
// IRIS — pièces communes des panneaux de graphes (Moyens, Personnel, Morgues)
//
// Chaque panneau bascule en tableau (« Voir en tableau ») : la couleur ne
// porte jamais seule, et un lecteur d'écran lit le tableau.
// ============================================================================

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/** Le bouton qui fait passer un panneau du graphe au tableau, et retour. */
export function Bascule({ table, onToggle }: { table: boolean; onToggle: () => void }) {
  const d = useModules().materiel;
  return (
    <button
      type="button"
      className="btn-discret min-h-[44px] px-2 text-xs md:min-h-[32px]"
      aria-pressed={table}
      aria-label={table ? d.show_chart : d.show_table}
      title={table ? d.show_chart : d.show_table}
      onClick={onToggle}
    >
      <Icon path={table ? UI_ICONS.activity : UI_ICONS.menu} size={13} />
      {table ? d.chart_short : d.table_short}
    </button>
  );
}

export function ChartEmpty({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-snug text-fg-3">{children}</p>;
}

/** Petit tableau d'un panneau, lisible au clavier et au lecteur d'écran. */
export function MiniTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-fg-3">
            {headers.map((h, i) => (
              <th key={h} scope="col" className={`py-1.5 font-medium ${i === 0 ? "text-start" : "text-end"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[0])} className="border-b border-line/60 last:border-b-0">
              {r.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row" dir="auto" className="max-w-[12rem] truncate py-1.5 text-start font-normal text-fg [text-align:match-parent]">
                    <bdi>{c}</bdi>
                  </th>
                ) : (
                  <td key={i} className="py-1.5 text-end tabular-nums text-fg-2">{c}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
