"use client";

import { usePathname } from "next/navigation";
import { useArgos } from "@/lib/store";
import { HOME_HREF } from "@/lib/nav";

/**
 * Classe à poser sur un bouton flottant de la coquille (conversations,
 * Copilot) : sous `lg`, la fenêtre des sections ouverte sur l'accueil est une
 * feuille qui le recouvre. `invisible` le retire aussi de l'ordre du clavier
 * et des lecteurs d'écran : on ne tabule pas vers un bouton qu'on ne voit pas.
 */
export function useHiddenUnderLauncher(): string {
  const pathname = usePathname();
  const open = useArgos((s) => s.launcherOpen);
  return pathname === HOME_HREF && open ? "max-lg:invisible" : "";
}
