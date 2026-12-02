"use client";

import { useSyncExternalStore } from "react";

/** Sous `lg` : le panneau n'est plus une bulle à côté du rail mais une feuille basse. */
const REQUETE = "(max-width: 1023px)";

function abonner(surChangement: () => void): () => void {
  const mq = window.matchMedia(REQUETE);
  mq.addEventListener("change", surChangement);
  return () => mq.removeEventListener("change", surChangement);
}

/**
 * Vrai quand la carte est en présentation étroite (feuille basse). Le placement
 * lui-même reste en CSS ; ce drapeau ne sert qu'aux décisions qui en dépendent
 * — quel bouton du rail est marqué, que fait un second appui. Rendu serveur :
 * présentation large, corrigée dès l'hydratation.
 */
export function useEtroit(): boolean {
  return useSyncExternalStore(
    abonner,
    () => window.matchMedia(REQUETE).matches,
    () => false,
  );
}
