"use client";

// ============================================================================
// IRIS — carte d'un nœud du réseau (unité, établissement, abri)
//
// La même forme pour les trois registres : un liseré d'état sur le bord de
// départ, une ligne d'en-tête (état, identifiant, insigne de la famille), le
// nom et le lieu, une jauge à graduations, puis trois chiffres. Toute la
// carte est une seule cible : le bouton du titre la couvre.
// ============================================================================

import type { ReactNode } from "react";
import type { Side } from "@/lib/sides";
import { TickMeter } from "@/components/console/TickMeter";
import { SideMark } from "@/components/console/SideMark";
import { SIGNAL_EDGE, SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

export interface NodeStat {
  label: string;
  value: string;
  /** Complément discret (« sur 24 »). */
  sub?: string;
  signal?: Signal;
}

export function NodeCard({
  id,
  title,
  place,
  status,
  insignia,
  side,
  meter,
  stats,
  note,
  onOpen,
  openLabel,
}: {
  id: string;
  title: string;
  place?: string;
  status: { label: string; signal: Signal };
  insignia?: ReactNode;
  /** Militaire ou civil : écrit au bout de la ligne du lieu. */
  side?: Side;
  meter: { label: string; value: number | null; signal: Signal; display?: string };
  stats: NodeStat[];
  /** Une ligne d'alerte sous les chiffres (« Relève à prévoir · 3 »). */
  note?: { label: string; signal: Signal };
  /** Ouvrir la fiche ; absent, la carte est un aperçu (création) : ni cible, ni élément de liste. */
  onOpen?: () => void;
  /** Nom accessible du geste (« Ouvrir la fiche de … ») ; par défaut le titre. */
  openLabel?: string;
}) {
  const Root = onOpen ? "li" : "div";
  const cadre = onOpen
    ? "group relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card transition-[border-color,box-shadow,transform] duration-150 ease-out focus-within:border-sec/60 hover:-translate-y-px hover:border-sec/50 hover:shadow-raised motion-reduce:hover:translate-y-0"
    : "relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card";
  return (
    <Root className={cadre}>
      <span aria-hidden className={`absolute inset-y-0 start-0 w-[3px] ${SIGNAL_EDGE[status.signal]}`} />
      <div className="flex flex-col gap-3 p-3.5 ps-4">
        <div className="flex items-center gap-2">
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${SIGNAL_FILL[status.signal]}`} />
          <span className={`truncate text-[11px] font-semibold uppercase tracking-[0.08em] ${SIGNAL_TEXT[status.signal]}`}>{status.label}</span>
          <span className="ms-auto flex shrink-0 items-center gap-1.5">
            <span dir="ltr" className="font-mono text-[11px] text-fg-3">
              {id}
            </span>
            {insignia}
          </span>
        </div>

        <div className="min-w-0">
          <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug text-fg">
            {onOpen ? (
              <button
                type="button"
                aria-label={openLabel}
                onClick={onOpen}
                className="text-start outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]"
              >
                <span dir="auto">{title}</span>
              </button>
            ) : (
              <span dir="auto">{title}</span>
            )}
          </h3>
          {(place || side) && (
            <div className="mt-1 flex items-center gap-2">
              <p dir="auto" className="min-w-0 flex-1 truncate text-xs text-fg-2 [text-align:match-parent]">
                {place}
              </p>
              {side && <SideMark side={side} size="xs" />}
            </div>
          )}
        </div>

        <div>
          <p className="mb-1 text-[11px] text-fg-3">{meter.label}</p>
          <TickMeter value={meter.value} signal={meter.signal} label={meter.label} display={meter.display} size="sm" />
        </div>

        <dl className="grid grid-cols-3 gap-2 border-t border-line pt-2.5">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="truncate text-[11px] text-fg-3">{s.label}</dt>
              <dd className={`truncate text-[13px] font-semibold tabular-nums ${s.signal ? SIGNAL_TEXT[s.signal] : "text-fg"}`}>
                {s.value}
                {s.sub && <span className="font-normal text-fg-3"> {s.sub}</span>}
              </dd>
            </div>
          ))}
        </dl>
        {note && (
          <p className={`-mt-1 flex items-center gap-1.5 text-xs font-medium ${SIGNAL_TEXT[note.signal]}`}>
            <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${SIGNAL_FILL[note.signal]}`} />
            {note.label}
          </p>
        )}
      </div>
    </Root>
  );
}

/** La grille des cartes : une colonne au téléphone, quatre sur un grand écran. */
export const NODE_GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";
