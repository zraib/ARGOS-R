"use client";

// ============================================================================
// IRIS — primitives partagées des écrans de flux (sismologie, météo) et du
// tableau de situation : tuile d'indicateur à sous-ligne, contrôle segmenté,
// pastille « en direct », interrupteur libellé, pied de source.
//
// Tout y est écrit avec les tokens du thème : aucune variante `dark:` à porter.
// ============================================================================

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

/** Micro-libellé (majuscules espacées) — le surtitre du design system. */
export const MICRO = "surtitre";

/**
 * Tuile d'indicateur : carré d'icône teinté + libellé + valeur (chiffres
 * tabulaires) + sous-ligne. Même gabarit que `ui/StatTile` ; elle s'en
 * distingue par sa sous-ligne posée SOUS la valeur, sur deux lignes au plus —
 * un nom de région ou d'établissement y tient, là où il déborderait à côté du
 * chiffre.
 *
 * `iconWrap`, `valueColor` et `subColor` sont des classes : à réserver aux
 * couleurs d'état, la valeur par défaut étant l'encre du texte.
 */
export function StatTile({
  icon, iconWrap, label, value, sub, subColor = "text-fg-3", valueColor = "text-fg",
}: {
  icon: string;
  iconWrap: string;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  subColor?: string;
  valueColor?: string;
}) {
  return (
    <div className="carte flex items-center gap-3 p-3 sm:p-4">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconWrap}`}>
        <Icon path={icon} size={20} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-xs text-fg-2">{label}</div>
        <div className={`mt-0.5 whitespace-nowrap text-2xl font-semibold leading-none tabular-nums ${valueColor}`}>{value}</div>
        {sub != null && <div className={`mt-1 line-clamp-2 break-words text-[11px] font-medium leading-snug ${subColor}`}>{sub}</div>}
      </div>
    </div>
  );
}

/** Groupe de boutons segmentés — même présentation que `ui/Segmented`. */
export function Seg({ children }: { children: ReactNode }) {
  return <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-line bg-surface-2 p-0.5">{children}</div>;
}

export function SegBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-[32px] items-center whitespace-nowrap rounded-[10px] px-3 text-[13px] font-medium transition-colors max-lg:min-h-[40px] ${
        on ? "bg-surface text-fg shadow-card dark:bg-surface-3" : "text-fg-2 hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Pastille « en direct ». Le point vert dit que le flux est suivi ; le rouge
 * reste aux alertes — une veille qui tourne n'est pas un état critique.
 */
export function LivePill({ label }: { label: string }) {
  return (
    <span className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-xs font-medium text-fg-2">
      <span aria-hidden className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      {label}
    </span>
  );
}

/** Interrupteur libellé compact (on/off) — couche carte, options de flux. */
export function ToggleChip({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className="flex min-h-[36px] items-center gap-2 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-fg-2 transition-colors hover:border-line-strong hover:text-fg max-lg:min-h-[44px]"
    >
      <span
        aria-hidden
        className={`inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border px-0.5 transition-colors ${
          on ? "border-transparent bg-accent-fill" : "border-line-strong bg-surface-3"
        }`}
      >
        <span
          className={`inline-block h-3 w-3 rounded-full transition-transform duration-150 motion-reduce:transition-none ${
            on ? "translate-x-3.5 bg-accent-on rtl:-translate-x-3.5" : "bg-fg-3"
          }`}
        />
      </span>
      {label}
    </button>
  );
}

/** Pied de page « source du flux » — même style sur tous les écrans de flux. */
export function SourceNote({ children }: { children: ReactNode }) {
  return <p className="text-xs text-fg-3">{children}</p>;
}
