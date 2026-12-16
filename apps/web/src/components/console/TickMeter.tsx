"use client";

// ============================================================================
// IRIS — jauge à graduations (console de réseau)
//
// Une rangée de traits plutôt qu'une barre pleine : la jauge se lit comme un
// instrument (« 15 traits sur 20 »), garde sa lecture en niveaux de gris, et
// reste nette à toute taille. Elle porte sa valeur pour les lecteurs d'écran
// (`role="meter"`) ; sans valeur connue, tous les traits restent éteints et
// le libellé dit « sans donnée ».
// ============================================================================

import { SIGNAL_FILL, SIGNAL_TEXT, type Signal } from "@/components/console/signal";

export function TickMeter({
  value,
  signal,
  label,
  display,
  ticks = 20,
  size = "md",
  showValue = true,
  className = "",
}: {
  /** Pourcentage 0–100 ; `null` quand la donnée manque. */
  value: number | null;
  signal: Signal;
  /** Ce que mesure la jauge, pour les lecteurs d'écran (« Préparation »). */
  label: string;
  /** Valeur affichée (« 78 % ») ; par défaut rien, la valeur numérique seule est annoncée. */
  display?: string;
  ticks?: number;
  size?: "sm" | "md";
  showValue?: boolean;
  className?: string;
}) {
  const v = value === null ? null : Math.max(0, Math.min(100, value));
  const lit = v === null ? 0 : Math.round((v / 100) * ticks);
  const h = size === "sm" ? "h-2.5" : "h-3.5";
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v ?? undefined}
        aria-valuetext={display}
        className="flex min-w-0 flex-1 items-end justify-between gap-[2px]"
      >
        {Array.from({ length: ticks }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={`${h} min-w-[2px] flex-1 rounded-[1px] transition-colors duration-200 ${i < lit ? SIGNAL_FILL[signal] : "bg-surface-3"}`}
          />
        ))}
      </div>
      {showValue && (
        <span aria-hidden className={`shrink-0 text-end font-mono text-[13px] font-semibold tabular-nums ${v === null ? "text-fg-3" : SIGNAL_TEXT[signal]}`}>
          {display ?? (v === null ? "—" : `${Math.round(v)}`)}
        </span>
      )}
    </div>
  );
}
