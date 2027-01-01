"use client";

// ============================================================================
// IRIS — colonnes : un compte par jour ou par tranche
//
// Des colonnes fines posées sur la même ligne, une part par nature, un filet
// de fond entre deux parts. Le total est écrit au-dessus de sa colonne ; le
// détail se lit au survol, au clavier (chaque colonne prend la sélection) et
// dans le tableau du panneau.
// ============================================================================

import { useState } from "react";
import { useFormat } from "@/lib/i18n/useFormat";

export interface ColumnPart {
  key: string;
  label: string;
  /** Classe de fond (`bg-…`). */
  fill: string;
}

export interface Column {
  key: string;
  /** Sous la colonne : un jour, une tranche. */
  label: string;
  /** En toutes lettres, dans le détail. */
  title?: string;
  values: Readonly<Record<string, number>>;
  /** Couleur propre à la colonne, quand la tranche EST un état ; elle remplace celle de la part. */
  fill?: string;
}

export function ColumnChart({ label, parts, columns, height = 168, adds = true }: {
  label: string;
  parts: readonly ColumnPart[];
  columns: readonly Column[];
  height?: number;
  /** Faux quand une même chose revient d'une colonne à l'autre (une région, plusieurs jours) : la légende n'en fait pas la somme. */
  adds?: boolean;
}) {
  const { n } = useFormat();
  const [hot, setHot] = useState<string | null>(null);
  const total = (c: Column) => parts.reduce((s, p) => s + (c.values[p.key] ?? 0), 0);
  const max = Math.max(1, ...columns.map(total));
  const cur = columns.find((c) => c.key === hot);
  const detail = (c: Column) => parts.filter((p) => (c.values[p.key] ?? 0) > 0).map((p) => `${p.label} ${n(c.values[p.key])}`).join(", ");
  return (
    <div className="flex flex-col gap-3">
      {parts.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
          {parts.map((p) => (
            <li key={p.key} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${p.fill}`} aria-hidden />
              {p.label}
              {(cur || adds) && <span className="font-semibold tabular-nums text-fg">{n((cur ? [cur] : columns).reduce((s, c) => s + (c.values[p.key] ?? 0), 0))}</span>}
            </li>
          ))}
        </ul>
      )}
      <ul aria-label={label} className="flex items-end gap-1 border-b border-line-strong" style={{ height }}>
        {columns.map((c) => {
          const t = total(c);
          const said = `${c.title ?? c.label} : ${detail(c) || n(0)}`;
          return (
            <li key={c.key} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <button
                type="button"
                aria-label={said}
                title={said}
                className="group flex h-full w-full cursor-default flex-col items-center justify-end gap-1 rounded-t focus-visible:outline focus-visible:outline-2"
                onPointerEnter={() => setHot(c.key)}
                onPointerLeave={() => setHot(null)}
                onFocus={() => setHot(c.key)}
                onBlur={() => setHot(null)}
              >
                <span className={`text-xs font-semibold tabular-nums ${t > 0 ? "text-fg" : "text-fg-3"}`}>{n(t)}</span>
                <span className={`flex w-full max-w-[34px] flex-col-reverse gap-0.5 transition-opacity duration-150 motion-reduce:transition-none ${hot && hot !== c.key ? "opacity-45" : ""}`} style={{ height: `${(78 * t) / max}%` }}>
                  {parts
                    .filter((p) => (c.values[p.key] ?? 0) > 0)
                    .map((p) => (
                      <span key={p.key} className={`w-full last:rounded-t ${c.fill ?? p.fill}`} style={{ flexGrow: c.values[p.key], flexBasis: 0 }} />
                    ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="-mt-2 flex gap-1 text-center text-[11px] leading-tight text-fg-3" aria-hidden>
        {columns.map((c) => (
          <span key={c.key} className="min-w-0 flex-1">
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}
