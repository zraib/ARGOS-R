"use client";

// ============================================================================
// IRIS — panneau d'un tableau de bord
//
// Un titre, UNE phrase qui dit ce que le dessin montre (calculée sur les
// données, jamais un slogan), le dessin, et la bascule en tableau : toute
// valeur se lit sans la couleur et sans la souris. Une ligne du tableau peut
// ouvrir la fiche de son entité, comme un clic sur sa marque.
// ============================================================================

import { useState, type ReactNode } from "react";
import { useModules } from "@/lib/store";
import { Panel } from "@/components/ui/Panel";
import { Bascule, ChartEmpty } from "@/components/charts/ChartParts";

export interface DashTable {
  headers: readonly string[];
  rows: readonly { key: string; cells: readonly (string | number)[]; onOpen?: () => void }[];
}

export function DashPanel({
  title,
  insight,
  table,
  empty,
  actions,
  className = "",
  children,
}: {
  title: string;
  insight?: ReactNode;
  /** Les mêmes valeurs en tableau. Absent quand le dessin est déjà un tableau ou une liste chiffrée. */
  table?: DashTable;
  /** Ce qui manque, dit en une phrase à la place d'un dessin vide. */
  empty?: string | null | false;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const montre = table && table.rows.length > 0 && !empty;
  return (
    <Panel
      title={title}
      subtitle={empty ? undefined : insight}
      className={className}
      actions={
        (actions || montre) && (
          <>
            {actions}
            {montre && <Bascule table={asTable} onToggle={() => setAsTable((v) => !v)} />}
          </>
        )
      }
    >
      {empty ? <ChartEmpty>{empty}</ChartEmpty> : montre && asTable ? <DataTable caption={title} {...table} /> : children}
    </Panel>
  );
}

function DataTable({ caption, headers, rows }: DashTable & { caption: string }) {
  return (
    <div className="max-h-[26rem] overflow-auto" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-fg-3">
            {headers.map((h, i) => (
              <th key={i} scope="col" className={`sticky top-0 border-b border-line bg-surface px-1.5 py-1.5 font-medium first:ps-0 last:pe-0 ${i === 0 ? "text-start" : "text-end"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line/60 last:border-b-0">
              {r.cells.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row" dir="auto" className="max-w-[13rem] py-1.5 pe-1.5 text-start font-normal text-fg [text-align:match-parent]">
                    {r.onOpen ? (
                      <button type="button" className="cible-tactile block max-w-full truncate underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2" onClick={r.onOpen}>
                        <bdi>{c}</bdi>
                      </button>
                    ) : (
                      <bdi className="block truncate">{c}</bdi>
                    )}
                  </th>
                ) : (
                  <td key={i} className="px-1.5 py-1.5 text-end tabular-nums text-fg-2 last:pe-0">{c}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** La grille d'un tableau de bord : douze colonnes au bureau, une seule au téléphone. */
export function DashGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-4">{children}</div>;
}

/** Largeurs d'un panneau dans la grille, écrites en entier pour Tailwind. */
export const SPAN = {
  full: "lg:col-span-12",
  wide: "lg:col-span-8",
  large: "lg:col-span-7",
  half: "lg:col-span-6",
  small: "lg:col-span-5",
  third: "lg:col-span-4",
} as const;

/** Autour d'un panneau venu d'un autre écran : il prend la hauteur de sa rangée. */
export const FILL = "[&>*]:h-full";

/** Le nom d'un ensemble qui se replie : fermé par défaut, il s'ouvre au clic. */
export function DashDisclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const d = useModules().tableaux;
  return (
    <section className="flex flex-col gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="btn-discret self-start text-sm max-lg:min-h-[44px]">
        <span aria-hidden className={`inline-block transition-transform duration-150 motion-reduce:transition-none rtl:rotate-180 ${open ? "rotate-90 rtl:rotate-90" : ""}`}>›</span>
        {title}
        <span className="sr-only">{open ? d.hide : d.show}</span>
      </button>
      {open && children}
    </section>
  );
}
