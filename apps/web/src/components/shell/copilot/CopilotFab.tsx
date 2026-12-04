"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict } from "@/lib/store";
import { FAB_BADGE, FAB_DISC, FAB_TIP } from "./floating";
import { useHiddenUnderLauncher } from "@/components/home/useLauncherSheet";

/** Identifiant du bouton : le tiroir lui rend le focus en se refermant. */
export const COPILOT_FAB_ID = "copilot-ouvrir";

/**
 * Bouton flottant d'ouverture du Copilot (visible quand le tiroir est fermé).
 *
 * `z-40`, comme le dock des conversations : SOUS les modales (`z-50`) — à
 * `z-50` il passait devant leur bouton d'action sur téléphone — et sous la
 * feuille de la carte ; au-dessus des surcouches de la carte (`z-20`/`z-30`).
 */
export function CopilotFab({ unread }: { unread: number }) {
  const t = useDict();
  const sousLaFeuille = useHiddenUnderLauncher();
  return (
    <button
      id={COPILOT_FAB_ID}
      type="button"
      aria-label={t.cp_open}
      aria-haspopup="dialog"
      onClick={() => useArgos.getState().openCopilot()}
      className={`group fixed bottom-4 end-4 z-40 rounded-full sm:bottom-6 sm:end-6 ${sousLaFeuille}`}
      style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <span className={`${FAB_DISC} text-accent group-hover:border-accent/60`}>
        <Icon path={UI_ICONS.copilot} size={27} strokeWidth={1.7} />
        {/* Nombre de réponses dans le fil : un repère, pas une alerte — il
            reste à la couleur de l'accent. */}
        {unread > 0 && <span className={`${FAB_BADGE} bg-accent-fill text-accent-on`}>{unread}</span>}
      </span>
      <span className={FAB_TIP}>{t.cp_title} · ⌘K</span>
    </button>
  );
}
