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

export interface RailTool<K extends string> {
  key: K;
  icon: string;
  label: string;
  /** Classes du bouton — un outil qui n'existe qu'à certaines largeurs (`lg:hidden`). */
  className?: string;
}

/**
 * Le rail d'outils : une colonne au bureau, une rangée défilable au doigt.
 * Chaque bouton ouvre SON panneau ; le bouton du panneau ouvert reste marqué.
 */
export function ToolRail<K extends string>({
  label,
  tools,
  active,
  folded = null,
  onPick,
}: {
  label: string;
  tools: readonly RailTool<K>[];
  active: K | null;
  /** Outil ouvert mais replié (feuille basse) : un point le rappelle sur son bouton. */
  folded?: K | null;
  onPick: (key: K) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`pointer-events-auto flex max-w-full overflow-x-auto overflow-y-hidden rounded-xl lg:flex-col lg:overflow-hidden ${MAP_SURFACE}`}
    >
      {tools.map((tool) => {
        const on = active === tool.key;
        return (
          <button
            key={tool.key}
            type="button"
            onClick={() => onPick(tool.key)}
            // Repère du bouton : le panneau qu'il a ouvert lui rend le focus en se fermant.
            data-tool={tool.key}
            title={tool.label}
            aria-label={tool.label}
            aria-expanded={on}
            className={`relative ${MAP_ICON_BTN} ${on ? MAP_BTN_ON : ""} ${tool.className ?? ""}`}
          >
            <Icon path={tool.icon} size={20} strokeWidth={on ? 2.1 : 1.8} />
            {folded === tool.key && !on && <span aria-hidden="true" className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-accent-fill ring-2 ring-surface" />}
            {/* Le trait d'accent double la teinte : l'état actif ne tient pas à la couleur seule. */}
            {on && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t-full bg-accent lg:inset-x-auto lg:inset-y-2.5 lg:start-0 lg:h-auto lg:w-[3px] lg:rounded-e-full lg:rounded-s-none"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Commutateur à deux ou trois positions (2D / 3D, Satellite / Plan). Ce sont
 * des bascules, pas des onglets : `aria-pressed` porte le choix courant, et
 * un trait d'accent le souligne — la teinte du fond seule se distingue mal.
 */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: readonly { value: T; label: ReactNode; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`pointer-events-auto flex overflow-hidden rounded-xl ${MAP_SURFACE} ${className}`}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={on}
            title={o.hint}
            className={`flex h-11 min-w-[44px] items-center justify-center whitespace-nowrap px-3.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:-outline-offset-2 lg:h-10 lg:min-w-[40px] ${
              i > 0 ? "border-s border-line" : ""
            } ${on ? "bg-accent-fill/20 text-accent shadow-[inset_0_-2px_0_rgb(var(--accent))]" : "text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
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
