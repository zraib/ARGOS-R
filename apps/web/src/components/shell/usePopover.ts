import { useEffect, useRef, type RefObject } from "react";

/**
 * Comportement commun des panneaux de la barre du haut (compte, langue,
 * notifications) : ils se referment au clic extérieur, à Échap (le focus
 * revient au bouton) et dès que le focus les quitte — un panneau resté ouvert
 * derrière la tabulation masque l'écran sans plus rien recevoir.
 *
 * `menu` : les flèches, Début et Fin parcourent les entrées (`role="menuitem…"`),
 * comme l'annonce le rôle `menu` à un lecteur d'écran.
 */
export function usePopover({
  open, close, root, trigger, menu = false,
}: {
  open: boolean;
  close: () => void;
  root: RefObject<HTMLElement | null>;
  trigger: RefObject<HTMLElement | null>;
  menu?: boolean;
}) {
  // La fermeture est lue par référence : les appelants en recréent une à
  // chaque rendu, et seul `open` doit réinstaller les écouteurs.
  const fermer = useRef(close);
  fermer.current = close;

  useEffect(() => {
    if (!open) return;
    const zone = root.current;
    const dehors = (e: MouseEvent) => {
      if (zone && !zone.contains(e.target as Node)) fermer.current();
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        fermer.current();
        trigger.current?.focus();
        return;
      }
      if (!menu || !zone || !zone.contains(document.activeElement)) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
      const entrees = Array.from(zone.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])'));
      if (entrees.length === 0) return;
      e.preventDefault();
      const i = entrees.indexOf(document.activeElement as HTMLElement);
      const suivant =
        e.key === "Home" ? 0 : e.key === "End" ? entrees.length - 1 : e.key === "ArrowDown" ? (i + 1) % entrees.length : i <= 0 ? entrees.length - 1 : i - 1;
      entrees[suivant].focus();
    };
    const sortie = (e: FocusEvent) => {
      const vers = e.relatedTarget as Node | null;
      if (zone && vers && !zone.contains(vers)) fermer.current();
    };
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", touche);
    zone?.addEventListener("focusout", sortie);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", touche);
      zone?.removeEventListener("focusout", sortie);
    };
  }, [open, menu, root, trigger]);
}
