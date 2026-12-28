"use client";

// ============================================================================
// IRIS — jauges à repère : une valeur, son maximum et le seuil à ne pas franchir
//
// Une ligne par entité : le nom, la jauge (la piste vaut la capacité ou
// l'objectif), un trait au seuil, puis le chiffre et son état écrits. Ce que
// marque le trait est dit une fois, sous la liste. Lignes triées par
// l'appelant, la plus préoccupante d'abord.
// ============================================================================

import { SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

export interface BulletRow {
  key: string;
  label: string;
  /** Part de la piste, de 0 à 100. */
  pct: number;
  signal: Signal;
  value: string;
  /** Complément sous le nom (« 41 sur 50 lits »). */
  sub?: string;
  /** État ou écart, écrit sous la valeur. */
  note?: string;
}

export function BulletRows({ label, rows, marks = [], onOpen, openLabel }: { label: string; rows: readonly BulletRow[]; marks?: readonly { at: number; label: string }[]; onOpen?: (key: string) => void; openLabel?: (name: string) => string }) {
  // Dans la cible du nom : au doigt, elle garde 44 px sans éloigner le complément de son nom.
  const sous = (r: BulletRow) => r.sub && <span className="block truncate text-[11px] tabular-nums text-fg-3">{r.sub}</span>;
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label={label} className="flex flex-col divide-y divide-line/60">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,40%)_minmax(0,1fr)_auto]">
            <span className="min-w-0">
              {onOpen ? (
                <button
                  type="button"
                  dir="auto"
                  className="cible-tactile group block w-full text-start [text-align:match-parent] focus-visible:outline focus-visible:outline-2"
                  title={openLabel?.(r.label) ?? r.label}
                  onClick={() => onOpen(r.key)}
                >
                  <span className="line-clamp-2 text-[13px] leading-snug text-fg underline-offset-2 group-hover:underline">{r.label}</span>
                  {sous(r)}
                </button>
              ) : (
                <span dir="auto" className="block [text-align:match-parent]" title={r.label}>
                  <span className="line-clamp-2 text-[13px] leading-snug text-fg">{r.label}</span>
                  {sous(r)}
                </span>
              )}
            </span>
            <span className="relative h-2.5 rounded-sm bg-surface-3 max-sm:order-last max-sm:col-span-2" aria-hidden>
              <span className={`absolute inset-y-0 start-0 rounded-sm ${SIGNAL_FILL[r.signal]}`} style={{ width: `${Math.max(1.5, Math.min(100, r.pct))}%` }} />
              {marks.map((m) => (
                <span key={m.at} title={m.label} className="absolute -inset-y-1 w-0.5 bg-fg-2" style={{ insetInlineStart: `${m.at}%` }} />
              ))}
            </span>
            <span className="w-[5.5rem] text-end">
              <span className={`block text-[13px] font-semibold tabular-nums ${SIGNAL_TEXT[r.signal]}`}>{r.value}</span>
              {r.note && <span className="block truncate text-[11px] text-fg-3">{r.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > 0 && marks.length > 0 && (
        <p className="flex items-center gap-1.5 text-[11px] text-fg-3">
          <span className="h-3 w-0.5 shrink-0 bg-fg-2" aria-hidden />
          {marks.map((m) => m.label).join(" · ")}
        </p>
      )}
    </div>
  );
}
