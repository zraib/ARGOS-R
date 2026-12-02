"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

// Classes des tableaux structurés d'une réponse : une seule définition pour
// que les sept blocs gardent le même gabarit. Alignements LOGIQUES
// (`text-start` / `text-end`) : en arabe, les colonnes se renversent.
/** Ligne d'en-tête de colonnes. */
export const BT_HEAD = "border-b border-line text-[11px] text-fg-3";
export const BT_TH = "whitespace-nowrap px-2.5 py-1.5 text-start font-medium";
export const BT_TH_NUM = "whitespace-nowrap px-2.5 py-1.5 text-end font-medium";
export const BT_TR = "border-b border-line/60 last:border-0";
/** Cellule : texte principal, texte secondaire, nombre. */
export const BT_TD = "px-2.5 py-1.5 font-medium text-fg";
export const BT_TD_MUTED = "px-2.5 py-1.5 text-fg-2";
export const BT_NUM = "whitespace-nowrap px-2.5 py-1.5 text-end font-mono tabular-nums text-fg-2";
/** Nombre SANS couleur : à compléter par une couleur d'état (`TONE_*`). */
export const BT_NUM_BARE = "whitespace-nowrap px-2.5 py-1.5 text-end font-mono tabular-nums";
/** Encadré simple, hors tableau. */
export const BT_BOX = "rounded-lg border border-line p-2.5 text-xs";
/** Titre d'un encadré simple (incident cible, séismes proches). */
export const BT_CAPTION = "text-[11px] font-semibold uppercase tracking-wide text-fg-3";

// Couleurs d'ÉTAT d'un chiffre (nominal, tendu, critique) — toujours portées
// par un nombre ou un libellé, jamais seules.
export const TONE_OK = "text-emerald-700 dark:text-emerald-400";
export const TONE_WARN = "text-amber-700 dark:text-amber-400";
export const TONE_BAD = "text-danger-600 dark:text-danger-400";

/** Cadre commun des tableaux structurés d'une réponse. */
export function BlockTable({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-line">
      <div className={`flex items-center gap-1.5 border-b border-line bg-surface-2 px-2.5 py-1.5 ${BT_CAPTION}`}>
        <Icon path={icon} size={12} className="shrink-0" />
        <span className="min-w-0 truncate">{title}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">{children}</table>
      </div>
    </div>
  );
}
