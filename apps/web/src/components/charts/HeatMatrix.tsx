"use client";

// ============================================================================
// IRIS — matrice chiffrée : lignes, colonnes, une teinte par case
//
// Un vrai tableau (en-têtes de ligne et de colonne) : la teinte dit où
// regarder, le chiffre est toujours écrit. Une seule couleur du clair au
// soutenu pour une grandeur ; les couleurs d'état seulement quand la case EST
// un état (saturé, en rupture). Trop large pour l'écran, le tableau défile et
// garde la colonne des noms en place.
// ============================================================================

import type { ReactNode } from "react";
import type { Signal } from "@/components/console/signal";

export interface HeatCell {
  text: string;
  /** Une précision sous le texte (« 74 mm »). */
  sub?: string;
  /** Intensité de la teinte de section, de 0 à 1. */
  level?: number;
  /** État de la case ; il remplace la teinte. */
  signal?: Signal;
  /** La case complète, en toutes lettres (« Al Haouz, réanimation : 0 lit libre »). */
  title?: string;
  /** La case ouvre ce qu'elle compte ; `title` dit quoi. */
  onOpen?: () => void;
}

export interface HeatRow {
  key: string;
  label: string;
  sub?: string;
  cells: readonly (HeatCell | null)[];
}

const SIGNAL_TINT: Record<Signal, string> = {
  ok: "bg-emerald-500/15",
  info: "bg-blue-500/20",
  warn: "bg-amber-500/25",
  high: "bg-orange-500/25",
  crit: "bg-danger-500/25",
  idle: "",
};

export function HeatMatrix({
  caption,
  corner,
  columns,
  rows,
  onRow,
  rowAction,
  footer,
}: {
  caption: string;
  /** En-tête de la colonne des noms. */
  corner: string;
  columns: readonly { key: string; label: ReactNode; title?: string }[];
  rows: readonly HeatRow[];
  onRow?: (key: string) => void;
  /** Ce que fait le clic sur un nom (« Ouvrir la fiche : … »). */
  rowAction?: (label: string) => string;
  footer?: HeatRow;
}) {
  const cell = (c: HeatCell | null, key: string) => {
    const props = {
      title: c?.title,
      className: `flex min-h-[30px] w-full flex-col items-center justify-center rounded px-1.5 text-center text-xs tabular-nums ${c?.sub ? "py-1 leading-tight" : ""} ${c ? "text-fg" : "text-fg-3"} ${c?.signal ? SIGNAL_TINT[c.signal] : ""}`,
      style: c && !c.signal && c.level ? { backgroundColor: `rgb(var(--sec) / ${(0.06 + 0.36 * Math.min(1, c.level)).toFixed(3)})` } : undefined,
    };
    const inside = (
      <>
        {c?.text ?? "·"}
        {c?.sub && <span className="whitespace-nowrap text-[11px] text-fg-2">{c.sub}</span>}
      </>
    );
    return (
      <td key={key} className="p-px">
        {c?.onOpen ? (
          <button type="button" aria-label={c.title} onClick={c.onOpen} {...props} className={`${props.className} font-semibold ring-inset hover:ring-1 hover:ring-line-strong focus-visible:outline focus-visible:outline-2 max-lg:min-h-[44px]`}>
            {inside}
          </button>
        ) : (
          <span {...props}>{inside}</span>
        )}
      </td>
    );
  };
  // Dans la cible du nom : au doigt, elle garde 44 px sans éloigner le complément de son nom.
  const sous = (r: HeatRow) => r.sub && <span className="block truncate text-[11px] text-fg-3">{r.sub}</span>;
  return (
    <div className="-mx-1 overflow-x-auto px-1" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full border-separate border-spacing-0 text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky start-0 z-[1] bg-surface pb-1.5 pe-3 text-start align-bottom font-medium text-fg-3">{corner}</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" title={c.title} className="min-w-[56px] px-1 pb-1.5 text-center align-bottom text-[11px] font-medium leading-tight text-fg-3">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" className="sticky start-0 z-[1] max-w-[11.5rem] bg-surface py-0.5 pe-3 text-start font-normal max-sm:max-w-[8.5rem]">
                {onRow ? (
                  <button
                    type="button"
                    dir="auto"
                    className="cible-tactile group block w-full text-start leading-snug [text-align:match-parent] focus-visible:outline focus-visible:outline-2"
                    title={rowAction?.(r.label) ?? r.label}
                    onClick={() => onRow(r.key)}
                  >
                    <span className="line-clamp-2 text-fg underline-offset-2 group-hover:underline">{r.label}</span>
                    {sous(r)}
                  </button>
                ) : (
                  <span dir="auto" className="block leading-snug [text-align:match-parent]" title={r.label}>
                    <span className="line-clamp-2 text-fg">{r.label}</span>
                    {sous(r)}
                  </span>
                )}
              </th>
              {columns.map((c, i) => cell(r.cells[i] ?? null, c.key))}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot>
            <tr className="font-semibold">
              <th scope="row" className="sticky start-0 z-[1] bg-surface pe-3 text-start text-fg">{footer.label}</th>
              {columns.map((c, i) => cell(footer.cells[i] ?? null, c.key))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
