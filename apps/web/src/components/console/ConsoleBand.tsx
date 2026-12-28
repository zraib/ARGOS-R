"use client";

// ============================================================================
// IRIS — bandeau de télémétrie d'un réseau (OPSnet, Hospinet, Abris)
//
// Ce qui remplace les quatre tuiles à icône : une seule bande, des chiffres
// séparés par des traits fins, puis le rail d'état qui dit en une ligne
// comment le réseau se répartit (prêtes / en alerte / déployées ; nominal /
// tendu / saturé). Chaque segment du rail est un bouton quand l'écran sait
// filtrer sur cet état : on lit, on clique, la liste suit.
//
// Le titre de la page (h1) est porté par la coquille : la bande n'en répète
// pas, elle ouvre sur un surtitre qui dit de quel réseau on parle.
// ============================================================================

import type { ReactNode } from "react";
import { SIGNAL_FILL, SIGNAL_HALO, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

export interface BandMetric {
  key: string;
  label: string;
  value: string;
  /** Complément du chiffre (« sur 3 450 »). */
  sub?: string;
  signal?: Signal;
}

export interface RailSegment {
  key: string;
  label: string;
  value: number;
  signal: Signal;
}

export function ConsoleBand({
  eyebrow,
  caption,
  metrics,
  rail,
  railLabel,
  activeSegment,
  onSegment,
  format = (n) => String(n),
  actions,
}: {
  /** Surtitre : le réseau et son périmètre (« Réseau d'action · 14 unités · 4 corps »). */
  eyebrow: string;
  /** Une phrase d'état (« 2 unités prêtes à partir maintenant »). */
  caption?: ReactNode;
  metrics: BandMetric[];
  rail?: RailSegment[];
  /** Ce que répartit le rail (« Unités par disponibilité »). */
  railLabel?: string;
  activeSegment?: string | null;
  /** Filtrer la liste sur un état ; absent, le rail n'est qu'une lecture. */
  onSegment?: (key: string | null) => void;
  format?: (n: number) => string;
  actions?: ReactNode;
}) {
  const total = rail?.reduce((s, r) => s + r.value, 0) ?? 0;
  return (
    <section className="carte trame-console relative overflow-hidden">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="surtitre flex items-center gap-2">
            <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-sec" />
            {eyebrow}
          </p>
          {caption && <p className="mt-1 text-[13px] text-fg-2">{caption}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>*]:flex-auto [&>*]:whitespace-nowrap">{actions}</div>}
      </div>

      <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {metrics.map((m, i) => (
          <div
            key={m.key}
            className={`min-w-0 px-4 py-3 sm:px-5 ${i > 0 ? "lg:border-s lg:border-line" : ""} max-lg:border-b max-lg:border-line ${i % 2 === 1 ? "max-sm:border-s" : ""} max-sm:border-line ${metrics.length % 2 === 1 && i === metrics.length - 1 ? "max-sm:col-span-2" : ""}`}
          >
            <dt className="surtitre leading-snug max-sm:break-words sm:truncate">{m.label}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
              <span className={`text-2xl font-semibold leading-none tracking-tight tabular-nums ${m.signal ? SIGNAL_TEXT[m.signal] : "text-fg"}`}>{m.value}</span>
              {m.sub && <span className="text-xs tabular-nums text-fg-3">{m.sub}</span>}
            </dd>
          </div>
        ))}
      </dl>

      {rail && total > 0 && (
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden>
            {rail.map((r) =>
              r.value > 0 ? (
                <span
                  key={r.key}
                  className={`${SIGNAL_FILL[r.signal]} h-full transition-opacity duration-150 ${activeSegment && activeSegment !== r.key ? "opacity-30" : ""}`}
                  style={{ width: `${(100 * r.value) / total}%` }}
                />
              ) : null,
            )}
          </div>
          <div role="group" aria-label={railLabel} className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {rail.map((r) => {
              const on = activeSegment === r.key;
              const body = (
                <>
                  <span aria-hidden className={`h-2 w-2 rounded-full ${SIGNAL_FILL[r.signal]} ${on ? SIGNAL_HALO[r.signal] : ""}`} />
                  <span className={on ? "text-fg" : "text-fg-2"}>{r.label}</span>
                  <span className={`font-mono font-semibold tabular-nums ${r.value > 0 ? SIGNAL_TEXT[r.signal] : "text-fg-3"}`}>{format(r.value)}</span>
                </>
              );
              return onSegment ? (
                <button
                  key={r.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onSegment(on ? null : r.key)}
                  className="cible-tactile -mx-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs transition-colors hover:bg-surface-3"
                >
                  {body}
                </button>
              ) : (
                <span key={r.key} className="inline-flex items-center gap-1.5 text-xs">
                  {body}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
