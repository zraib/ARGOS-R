"use client";

import { useArgos, useDict } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";

/**
 * Toast : le compte rendu bref d'un geste. Le store le referme seul, après un
 * délai proportionné à la longueur du texte ; le bouton de fermeture le retire
 * tout de suite.
 *
 * EN HAUT, centré, sous l'en-tête. Le bas de l'écran appartient à la rangée
 * des boutons flottants (Copilot, conversations) et aux fenêtres qui montent
 * au-dessus d'elle : y poser le toast le faisait recouvrir. Le centrage se
 * fait par les marges (`inset-x-0 mx-auto`), identique dans les deux sens de
 * lecture — et non par une translation, que l'animation d'entrée écrase en
 * posant son propre `transform`. Sur téléphone il couvre l'en-tête, pas le
 * titre de la fenêtre ouverte dessous. Quand une alerte sismique occupe déjà cette
 * place, le toast descend d'un cran.
 *
 * Le pictogramme est NEUTRE : le même toast porte un succès comme un échec,
 * et une coche verte au-dessus de « Échec de l'envoi » mentirait.
 */
export function Toast() {
  const toast = useArgos((s) => s.toast);
  const alerte = useArgos((s) => s.quakeAlert !== null);
  const dismiss = useArgos((s) => s.dismissToast);
  const t = useDict();
  if (!toast) return null;
  return (
    <div
      className={`fixed inset-x-0 z-[61] mx-auto flex w-[min(92vw,28rem)] animate-fade-in-up items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-overlay motion-reduce:animate-none ${
        alerte ? "top-[calc(15rem+var(--bandeau))]" : "top-[calc(0.5rem+var(--bandeau))] lg:top-[calc(4.75rem+var(--bandeau))]"
      }`}
      role="status"
      aria-live="polite"
    >
      <Icon path={UI_ICONS.info} size={17} className="mt-px shrink-0 text-accent" />
      <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug text-fg">{toast}</span>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t.cp_close}
        title={t.cp_close}
        className="-my-1 -me-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg max-lg:h-11 max-lg:w-11 max-lg:-my-2.5"
      >
        <Icon path={UI_ICONS.close} size={15} />
      </button>
    </div>
  );
}
