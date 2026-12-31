"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { basculerPleinEcran } from "@/lib/kiosque";
import { useKiosque } from "@/lib/useKiosque";
import { useModules } from "@/lib/store";

/**
 * Entrer ou sortir du plein écran. Absent quand le navigateur ne le permet pas
 * (iPhone) et quand le poste est lancé en kiosque : la page n'a alors pas la
 * main sur le plein écran, un bouton sans effet serait un défaut.
 */
export function FullscreenButton({ className }: { className: string }) {
  const sh = useModules().shell;
  const { possible, actif } = useKiosque();
  if (!possible) return null;
  if (actif && typeof document !== "undefined" && !document.fullscreenElement) return null;
  const label = actif ? sh.top_fullscreen_exit : sh.top_fullscreen_enter;
  return (
    <button type="button" onClick={basculerPleinEcran} aria-label={label} title={label} className={className}>
      <Icon path={actif ? UI_ICONS.shrink : UI_ICONS.expand} size={17} />
    </button>
  );
}
