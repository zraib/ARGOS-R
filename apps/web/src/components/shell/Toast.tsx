"use client";

import { useArgos } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/**
 * Toast de confirmation (auto-fermé par le store après 4 s).
 *
 * EN HAUT, centré, sous l'en-tête. Le bas de l'écran appartient à la rangée
 * des boutons flottants (Copilot, conversations) et aux fenêtres qui montent
 * au-dessus d'elle : y poser le toast le faisait recouvrir. Le centrage se
 * fait par les marges (`inset-x-0 mx-auto`), identique dans les deux sens de
 * lecture — et non par une translation, que l'animation d'entrée écrase en
 * posant son propre `transform`. Quand une alerte sismique occupe déjà cette
 * place, le toast descend d'un cran.
 *
 * Le pictogramme est NEUTRE : le même toast porte un succès comme un échec,
 * et une coche verte au-dessus de « Échec de l'envoi » mentirait.
 */
export function Toast() {
  const toast = useArgos((s) => s.toast);
  const alerte = useArgos((s) => s.quakeAlert !== null);
  if (!toast) return null;
  return (
    <div
      className={`fixed inset-x-0 z-[61] mx-auto flex w-[min(92vw,28rem)] animate-fade-in-up items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-overlay motion-reduce:animate-none ${
        alerte ? "top-[15rem]" : "top-[4.25rem] lg:top-[4.75rem]"
      }`}
      role="status"
      aria-live="polite"
    >
      <Icon path={UI_ICONS.info} size={17} className="mt-px shrink-0 text-accent" />
      <span className="min-w-0 break-words text-sm font-medium leading-snug text-fg">{toast}</span>
    </div>
  );
}
