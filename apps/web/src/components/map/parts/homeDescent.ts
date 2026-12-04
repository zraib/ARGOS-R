"use client";

// ============================================================================
// components/map/parts/homeDescent.ts — la descente de l'espace est-elle en cours ?
//
// La caméra de l'accueil (`useHomeCamera`) lance la descente sur le pays ;
// l'habillage de la carte (rail d'outils, zoom, boussole, lecture du curseur)
// ne revient qu'à son terme, quand le pays est là. Les deux vivent dans des
// composants différents (`MapWorkspace`, `MapCanvas`) : l'état passe par ce
// petit magasin plutôt que par le magasin de l'application, qui n'a pas à
// connaître une animation de caméra.
// ============================================================================

import { useSyncExternalStore } from "react";

let enCours = false;
const abonnes = new Set<() => void>();

/** Début (true) ou fin (false) de la descente. */
export function setHomeDescent(v: boolean): void {
  if (v === enCours) return;
  enCours = v;
  abonnes.forEach((f) => f());
}

function abonner(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** La descente de l'espace vers le pays est-elle en cours ? */
export function useHomeDescent(): boolean {
  return useSyncExternalStore(
    abonner,
    () => enCours,
    () => false,
  );
}
