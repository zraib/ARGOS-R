"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict } from "@/lib/store";

// Largeurs maximales appliquées seulement à partir de `sm` : sous ce seuil la
// modale occupe toute la largeur de l'écran (feuille ancrée en bas).
const SIZES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
  "2xl": "sm:max-w-6xl",
  // Presque tout l'écran, à hauteur fixe : une table de travail (le configurateur
  // d'un abri), dont les colonnes défilent chacune pour soi.
  full: "h-[96dvh] !max-h-[96dvh] sm:h-[94dvh] sm:!max-h-[94dvh] sm:max-w-[min(1720px,calc(100vw-2rem))]",
} as const;

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  size?: keyof typeof SIZES;
  /** Attend une réponse : ni croix, ni voile, ni Échap ne la ferment (message Flash). */
  held?: boolean;
  children: ReactNode;
}

/**
 * La pile des modales ouvertes, dans l'ordre d'ouverture. Seule celle du
 * dessus répond à Échap et tient le piège à focus : sans cela, une modale
 * ouverte depuis une autre (le bilan des victimes depuis la fiche d'incident,
 * la création d'un hôpital depuis un compte) fermait les deux d'un coup, et
 * la modale du dessous ramenait le focus chez elle à chaque tabulation.
 */
const PILE: symbol[] = [];

/**
 * Recrée le <Modal> d'AminDesign : voile, panneau arrondi (`rounded-card`), fermeture par Échap.
 * Adaptatif : feuille ancrée en bas et pleine largeur sous `sm`, boîte centrée
 * au-dessus. Hauteur bornée en `dvh` (la barre d'adresse mobile rétracte `vh`),
 * en-tête figé pour que la fermeture reste atteignable pendant le défilement.
 *
 * RENDUE DANS <body> (portail), jamais dans l'élément qui l'ouvre : une modale
 * ouverte depuis une autre restait autrement enfermée dans la surface de la
 * première — recadrée, tronquée, à faire défiler dans une boîte — parce qu'un
 * ancêtre à `overflow` ou à `backdrop-filter` devient le bloc contenant d'un
 * `position: fixed`. Chaque modale a désormais tout l'écran ; la dernière
 * ouverte passe au-dessus.
 */
export function Modal({ open, title, onClose, size = "lg", held = false, children }: ModalProps) {
  const t = useDict();
  const panneau = useRef<HTMLDivElement>(null);
  const id = useRef<symbol>(Symbol("modal"));
  // Le portail n'a de cible qu'après le montage : au rendu serveur, rien.
  const [monte, setMonte] = useState(false);
  useEffect(() => setMonte(true), []);
  /**
   * `onClose` gardé dans une RÉFÉRENCE, et l'effet ne dépend que de `open`.
   *
   * La plupart des appelants passent une fonction fléchée définie dans leur
   * corps de rendu : son identité change à chaque rendu, donc à chaque frappe.
   * Avec `onClose` en dépendance, l'effet se démontait puis se remontait à
   * chaque caractère tapé — rendant le focus au déclencheur, puis le posant sur
   * le premier élément focalisable de la boîte. Le curseur sautait hors du
   * champ en cours de saisie, dans TOUTES les modales de l'application.
   *
   * La référence est mise à jour à chaque rendu : la fermeture appelle donc
   * toujours la version courante, sans que l'installation ne rejoue.
   */
  const leave = held ? () => undefined : onClose;
  const fermer = useRef(leave);
  fermer.current = leave;

  // L'installation attend le portail (`monte`) : une modale montée déjà
  // ouverte — `{ouvert && <Modal open … />}`, ou un composant chargé à la
  // demande — n'a pas encore de panneau à son premier effet, et le focus
  // resterait sur le bouton qu'elle recouvre.
  useEffect(() => {
    if (!open || !monte) return;
    const moi = id.current;
    PILE.push(moi);
    const auDessus = () => PILE[PILE.length - 1] === moi;

    // Le focus est RENDU à l'élément qui a ouvert la modale : sans cela il
    // retombe sur <body> à la fermeture, et la navigation au clavier repart du
    // haut de la page — on perd sa place à chaque consultation.
    const declencheur = document.activeElement as HTMLElement | null;

    // Le fond ne défile plus derrière la modale : le geste de molette y était
    // capté par la page et non par la boîte, qui semblait alors figée.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusables = () =>
      Array.from(
        panneau.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    const onKey = (e: KeyboardEvent) => {
      // Une modale en couvre une autre : seule celle du dessus répond.
      if (!auDessus()) return;
      if (e.key === "Escape") {
        fermer.current();
        return;
      }
      // PIÈGE À FOCUS. Sans lui, la tabulation sort de la modale et parcourt la
      // page qu'elle recouvre : un utilisateur au clavier se retrouve à piloter
      // un écran qu'il ne voit plus.
      if (e.key !== "Tab") return;
      const f = focusables();
      if (f.length === 0) return;
      const premier = f[0];
      const dernier = f[f.length - 1];
      const actif = document.activeElement as HTMLElement | null;
      const dedans = actif !== null && panneau.current?.contains(actif) === true;
      let cible: HTMLElement | null = null;
      if (!dedans) {
        // Le focus est sorti de la boîte (retombé sur <body>) : on l'y ramène.
        cible = e.shiftKey ? dernier : premier;
      } else if (e.shiftKey && actif === premier) {
        cible = dernier;
      } else if (!e.shiftKey && actif === dernier) {
        cible = premier;
      } else if (!f.includes(actif)) {
        // Le focus est sur un élément qui n'est plus tabulable (un bouton que
        // l'étape vient de désactiver, la boîte elle-même) : la tabulation
        // repart de sa place dans la boîte, sans jamais en sortir.
        const apres = (el: HTMLElement) => (actif.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        cible = e.shiftKey ? ([...f].reverse().find((el) => !apres(el)) ?? dernier) : (f.find(apres) ?? premier);
      }
      if (cible) {
        e.preventDefault();
        cible.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    // Le focus entre dans la boîte à l'ouverture, sinon le lecteur d'écran
    // continue d'annoncer la page du dessous.
    const t = window.setTimeout(() => {
      if (panneau.current?.contains(document.activeElement)) return;
      // Une fenêtre qui attend une réponse s'ouvre sous la main de quelqu'un qui tape :
      // le focus va à la boîte, pas au bouton qu'une touche presserait.
      (held ? panneau.current : (focusables()[0] ?? panneau.current))?.focus();
    }, 0);

    return () => {
      const k = PILE.indexOf(moi);
      if (k >= 0) PILE.splice(k, 1);
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
      document.body.style.overflow = overflow;
      // Le focus ne revient au déclencheur que s'il était encore DANS la boîte,
      // ou retombé sur <body> quand elle a disparu ; s'il est déjà ailleurs (un
      // champ en cours de saisie), on ne le vole pas.
      const actif = document.activeElement;
      if (!actif || actif === document.body || panneau.current?.contains(actif)) {
        if (declencheur?.isConnected) declencheur.focus();
      }
    };
  }, [open, monte]);

  // Un bouton qui tient le focus et que l'étape suivante retire (« Suivant »
  // remplacé par « Enregistrer ») laisse le focus sur <body> : il est ramené
  // sur la boîte, pour que lecteur d'écran et tabulation y restent.
  useEffect(() => {
    if (!open || PILE[PILE.length - 1] !== id.current) return;
    const actif = document.activeElement;
    if (!actif || actif === document.body) panneau.current?.focus();
  });

  if (!open || !monte) return null;

  return createPortal(
    <div className="fixed inset-x-0 bottom-0 top-[var(--bandeau)] z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 animate-fade-in bg-black/55"
        onClick={leave}
        aria-hidden="true"
      />
      <div
        ref={panneau}
        tabIndex={-1}
        role={held ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-label={title}
        className={`relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-card outline-none border border-line bg-surface shadow-overlay animate-fade-in-up sm:rounded-card ${SIZES[size]}`}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 pb-3 pt-4 sm:border-b-0 sm:px-6 sm:pb-5 sm:pt-6">
          {/* Deux lignes au plus : un titre long (nom d'établissement) reste lisible. */}
          <h2 className="line-clamp-2 min-w-0 text-base font-semibold leading-snug text-fg">{title}</h2>
          {!held && (
            <button
              className="cible-tactile -me-1.5 flex shrink-0 items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
              onClick={onClose}
              aria-label={t.cp_close}
            >
              <Icon path={UI_ICONS.close} size={16} strokeWidth={2} />
            </button>
          )}
        </div>
        {/* Seul le corps défile, et VERTICALEMENT seulement : un axe `visible`
            à côté d'un axe `auto` devient `auto` lui aussi, et tout enfant trop
            large ouvrait un défilement horizontal au lieu d'être contenu.
            `overscroll-contain` empêche l'entraînement de la page derrière la
            modale sur mobile. `relative` : sans lui, un champ masqué
            (`sr-only`, donc positionné) se rattacherait au cadre, et le viser
            ferait défiler le cadre lui-même, contenu compris, hors de vue. */}
        <div className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 pt-3 sm:px-6 sm:pb-6 sm:pt-0">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
