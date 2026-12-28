"use client";

// ============================================================================
// IRIS — l'infobulle d'un graphique
//
// Posée par-dessus le tracé, du côté où il reste de la place ; elle ne prend
// jamais la souris. Le tableau du panneau dit les mêmes valeurs : l'infobulle
// est un confort, pas le seul accès à un chiffre.
// ============================================================================

import type { ReactNode } from "react";

export function ChartTip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = x > width / 2;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-10 max-w-[230px] rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-fg shadow-raised"
      style={{ top: Math.max(0, y), ...(left ? { right: width - x + 12 } : { left: x + 12 }) }}
    >
      {children}
    </div>
  );
}

/** Une ligne d'infobulle : la marque, le libellé, la valeur. */
export function TipRow({ color, dash, label, value }: { color?: string; dash?: boolean; label: string; value: string }) {
  return (
    <span className="flex items-center gap-2 py-px">
      {color && <span className="w-3 shrink-0 border-t-2" style={{ borderColor: color, borderStyle: dash ? "dashed" : "solid" }} />}
      <span dir="auto" className="min-w-0 flex-1 truncate text-fg-2">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  );
}
