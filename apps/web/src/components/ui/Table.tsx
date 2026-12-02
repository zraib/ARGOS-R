import type { ReactNode } from "react";

/**
 * Table dans une carte avec ligne d'en-tête standard. Les lignes utilisent les
 * classes exportées. `caption` nomme la table pour un lecteur d'écran (elle
 * n'est pas affichée : le titre de l'écran ou du panneau la dit déjà à l'œil).
 */
export function Table({ headers, children, caption }: { headers: ReactNode[]; children: ReactNode; caption?: string }) {
  return (
    <div className="carte overflow-x-auto">
      <table className="w-full text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line">
            {headers.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-wider text-fg-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const TR = "border-b border-line/60 transition-colors last:border-b-0 hover:bg-surface-2";
export const TD = "px-4 py-2.5";
export const TD_MUTED = "px-4 py-2.5 text-xs text-fg-2";
export const TD_MONO = "px-4 py-2.5 font-mono text-xs text-fg-2";
export const TD_STRONG = "px-4 py-2.5 font-medium text-fg";
