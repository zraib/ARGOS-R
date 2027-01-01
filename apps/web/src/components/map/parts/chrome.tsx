"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { MAP_BTN_ON, MAP_ICON_BTN, MAP_SURFACE } from "@/lib/map/overlay";

// ============================================================================
// L'habillage de la carte : les commandes qui flottent dessus.
//
// Tout ce qui se pose sur la carte partage la même surface (`MAP_SURFACE`), la
// même taille de bouton (40 px, 44 au doigt) et le même état actif (l'accent).
// Un groupe de commandes est une boîte à bord fin dont les boutons se touchent
// — comme le groupe natif de MapLibre (zoom, boussole), habillé pareil dans
// `globals.css`. Une commande de carte ne se recopie pas : elle se compose
// avec ces pièces.
// ============================================================================

/** Bouton d'icône autonome (plein écran, mesure…) : sa propre surface. */
export function ChromeButton({
  label,
  icon,
  active = false,
  expanded,
  onClick,
  className = "",
}: {
  label: string;
  icon: string;
  /** Bascule enfoncée : rendue par `aria-pressed` et par l'accent. */
  active?: boolean;
  /** Le bouton ouvre un panneau : `aria-expanded` remplace alors `aria-pressed`. */
  expanded?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      // `box-content` : le bord s'ajoute aux 40 px, comme pour un groupe. Enfoncé,
      // le bord prend l'accent : l'état ne tient pas à la seule teinte du fond.
      className={`pointer-events-auto box-content rounded-xl ${MAP_SURFACE} ${MAP_ICON_BTN} ${active || expanded ? `${MAP_BTN_ON} !border-accent` : ""} ${className}`}
    >
      <Icon path={icon} size={18} strokeWidth={2} />
    </button>
  );
}

/** Pastille d'information posée sur la carte (fond de carte absent, consigne en cours). */
export function ChromeNote({ icon, children, className = "" }: { icon?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium text-fg-2 ${MAP_SURFACE} ${className}`}>
      {icon && <Icon path={icon} size={14} className="shrink-0 text-fg-3" />}
      <span className="min-w-0">{children}</span>
    </div>
  );
}
