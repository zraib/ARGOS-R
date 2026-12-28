"use client";

// ============================================================================
// IRIS — barres empilées, une par ligne, avec leur légende chiffrée
//
// `share` : chaque barre occupe toute la largeur (on compare des
// répartitions). Sinon sa longueur suit le total de la ligne (on compare des
// volumes). Les parts sont séparées par un trait de fond, le total est écrit.
// ============================================================================

import { useFormat } from "@/lib/i18n/useFormat";

export interface StackPart {
  key: string;
  label: string;
  /** Classe de fond (`bg-…`) de la part. */
  fill: string;
}

export interface StackRow {
  key: string;
  label: string;
  values: Readonly<Record<string, number>>;
  /** Écrit à droite à la place du total. */
  figure?: string;
}

export function StackBars({ label, parts, rows, share = false, onOpen, openLabel }: { label: string; parts: readonly StackPart[]; rows: readonly StackRow[]; share?: boolean; onOpen?: (key: string) => void; openLabel?: (name: string) => string }) {
  const { n } = useFormat();
  const total = (r: StackRow) => parts.reduce((s, p) => s + (r.values[p.key] ?? 0), 0);
  const max = Math.max(1, ...rows.map(total));
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2">
        {parts.map((p) => (
          <li key={p.key} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${p.fill}`} aria-hidden />
            {p.label}
            <span className="font-semibold tabular-nums text-fg">{n(rows.reduce((s, r) => s + (r.values[p.key] ?? 0), 0))}</span>
          </li>
        ))}
      </ul>
      <ul aria-label={label} className="flex flex-col gap-2">
        {rows.map((r) => {
          const t = total(r);
          const detail = parts.filter((p) => (r.values[p.key] ?? 0) > 0).map((p) => `${p.label} ${n(r.values[p.key])}`).join(", ");
          return (
            <li key={r.key} className="grid grid-cols-[minmax(0,36%)_minmax(0,1fr)_3rem] items-center gap-2.5">
              {onOpen ? (
                <button type="button" dir="auto" className="cible-tactile text-start text-xs leading-snug text-fg-2 underline-offset-2 [text-align:match-parent] hover:text-fg hover:underline focus-visible:outline focus-visible:outline-2" title={openLabel?.(r.label) ?? r.label} onClick={() => onOpen(r.key)}>
                  <span className="line-clamp-2">{r.label}</span>
                </button>
              ) : (
                <span dir="auto" className="line-clamp-2 text-xs leading-snug text-fg-2 [text-align:match-parent]" title={r.label}>{r.label}</span>
              )}
              <span className="flex h-3 min-w-0 gap-0.5" style={{ width: share ? "100%" : `${(100 * t) / max}%` }} title={`${r.label} : ${detail}`} aria-hidden>
                {parts.filter((p) => (r.values[p.key] ?? 0) > 0).map((p) => (
                  <span key={p.key} className={`h-full first:rounded-s-sm last:rounded-e-sm ${p.fill}`} style={{ flexGrow: r.values[p.key], flexBasis: 0 }} />
                ))}
              </span>
              <span className="text-end text-xs font-semibold tabular-nums text-fg">
                <span aria-hidden>{r.figure ?? n(t)}</span>
                <span className="sr-only">{detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
