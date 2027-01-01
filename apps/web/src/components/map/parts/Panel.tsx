"use client";

import type { KeyboardEvent, ReactNode, Ref } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { MAP_SURFACE } from "@/lib/map/overlay";

// ============================================================================
// Le panneau de carte : UN gabarit pour les couches, la légende, le suivi
// aérien, les simulateurs, la boîte à outils et la fiche de sélection.
//
//   en-tête   icône de section · titre · pastille éventuelle · replier (feuille) · fermer
//   corps     défile seul (`PanelBody`)
//   pied      actions, toujours visibles sous le corps (`PanelFooter`)
//
// Le panneau peut recevoir le focus (`panelRef`) : l'appelant l'y amène quand
// un bouton vient de l'ouvrir. Échap, où que soit le focus dans le panneau, le
// ferme.
//
// Le MÊME panneau est une bulle flottante au bureau et une feuille ancrée en
// bas au doigt : c'est l'appelant qui le place (classes de position), le
// gabarit ne change pas — un panneau n'est monté qu'une fois.
// ============================================================================

export function MapPanel({
  title,
  icon,
  lead,
  badge,
  onClose,
  closeLabel,
  onFold,
  panelRef,
  className = "",
  children,
}: {
  title: string;
  icon?: string;
  /** À la place de l'icône : le repère de ce que la fiche montre. */
  lead?: ReactNode;
  /** Pastille à droite du titre (« Simulation »). */
  badge?: ReactNode;
  onClose: () => void;
  /** Nom accessible du bouton de fermeture ; par défaut « Fermer le panneau {titre} ». */
  closeLabel?: string;
  /** Replier la feuille (sous `lg`) sans fermer le panneau : on veut voir la carte, pas perdre ses réglages. */
  onFold?: () => void;
  /** Le panneau lui-même, pour y amener le focus à l'ouverture. */
  panelRef?: Ref<HTMLElement>;
  /** Position et dimensions — bulle au bureau, feuille au doigt. */
  className?: string;
  children: ReactNode;
}) {
  const c = useModules().carte;
  // Échap ferme le panneau. L'événement s'arrête ici : il ne quitte pas aussi
  // le plein écran de la carte, qui écoute la même touche. Une fenêtre ouverte
  // depuis le panneau (la fiche d'une substance) vit ailleurs dans la page, mais
  // ses touches remontent jusqu'ici par l'arbre React : Échap n'y ferme qu'elle.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (!e.currentTarget.contains(e.target as Node)) return;
    e.stopPropagation();
    onClose();
  };
  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-label={title}
      onKeyDown={onKeyDown}
      className={`carte-panneau pointer-events-auto flex min-h-0 flex-col overflow-hidden text-fg focus:outline-none ${MAP_SURFACE} ${className}`}
    >
      <header className="flex min-h-[48px] shrink-0 items-center gap-2 border-b border-line ps-3 pe-1.5 lg:min-h-[44px]">
        {lead}
        {icon && <Icon path={icon} size={16} className="shrink-0 text-sec" />}
        {/* Le titre d'une fiche vient des données : `dir="auto"` lui garde son sens de
            lecture, et l'alignement suit celui de l'interface. */}
        <h2 dir="auto" className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-fg rtl:text-right">
          {title}
        </h2>
        {badge}
        {onFold && (
          <button
            type="button"
            onClick={onFold}
            aria-label={tpl(c.fold_panel, { nom: title })}
            title={c.fold}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg focus-visible:-outline-offset-2 lg:hidden"
          >
            <Icon path={UI_ICONS.chevronDown} size={17} strokeWidth={2} />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel ?? tpl(c.close_panel, { nom: title })}
          title={c.close}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg focus-visible:-outline-offset-2 lg:h-8 lg:w-8"
        >
          <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
        </button>
      </header>
      {children}
    </section>
  );
}

/** Le corps d'un panneau : lui seul défile, sans entraîner la carte en bout de liste. */
export function PanelBody({ children, className = "", bodyRef }: { children: ReactNode; className?: string; bodyRef?: Ref<HTMLDivElement> }) {
  return (
    <div ref={bodyRef} className={`flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden overscroll-contain p-3 text-[13px] ${className}`}>
      {children}
    </div>
  );
}

/** Le pied d'un panneau : ses actions, hors du défilement. */
export function PanelFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-surface-2/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3">
      {children}
    </footer>
  );
}

/** Un bloc titré dans le corps d'un panneau : surtitre, action éventuelle, contenu. */
export function PanelSection({
  title,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex flex-col gap-2 ${className}`}>
      {(title || action) && (
        <div className="flex min-h-6 items-center justify-between gap-2">
          {title && <h3 className="surtitre min-w-0 truncate">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Pastille « Simulation » : la couleur de la section, jamais une couleur d'état. */
export function SimBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-md border border-sec/40 bg-sec/10 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-sec">
      {label}
    </span>
  );
}
