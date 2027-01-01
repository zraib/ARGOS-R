// ============================================================================
// components/map/layers/sims.ts — les modèles de l'espace de modélisation, vus
// de la carte
//
// La carte n'a que deux lignes à écrire pour eux : `setupSimLayers` à la pose
// du style, `useSimsOnMap` pour la suite. Un modèle qui attend un point le dit
// par `simPicking`, et la carte lui remet le clic par `pickSimPoint` : ajouter
// un modèle ne demande plus de toucher à la carte.
// ============================================================================

import { useEffect, type RefObject } from "react";
import { usePathname } from "next/navigation";
import type maplibregl from "maplibre-gl";
import { HREF } from "@/lib/nav";
import { useArgos } from "@/lib/store";
import { setupShakeLayers, syncShake } from "@/components/map/layers/shake";

/** L'écran qui montre le séisme simulé : ailleurs, il ne se voit pas. */
const onShakeScreen = (path: string | null) => path?.startsWith(HREF.simQuake) === true;
const here = () => (typeof window === "undefined" ? null : window.location.pathname);

/** Un modèle attend-il un point sur la carte ? Le feu, la crue et le tsunami le disent chacun par leur drapeau, les suivants par `simPicking`. */
const awaitsPoint = (s: ReturnType<typeof useArgos.getState>): boolean => s.simPicking !== null || s.floodArming || s.fireArming || s.tsunamiArming;

/**
 * Tant qu'un modèle attend son point, le clic le pose, même sur un repère :
 * la carte porte `carte-pointe` et ses repères laissent passer le clic
 * (`globe.css`). Sans cela, viser une ville ouvrait la fiche de l'unité posée
 * dessus au lieu de poser le point.
 */
const markPicking = (map: maplibregl.Map, on: boolean): void => void map.getContainer().classList.toggle("carte-pointe", on);

/** Pose les couches des modèles, puis ce que le magasin porte déjà. À appeler une fois le style prêt. */
export function setupSimLayers(map: maplibregl.Map): void {
  setupShakeLayers(map);
  syncShake(map, onShakeScreen(here()));
  markPicking(map, awaitsPoint(useArgos.getState()));
}

/** Tient la carte à jour de ce que les modèles portent. Sans effet tant que le style n'est pas posé : `setupSimLayers` rattrape alors tout d'un coup. */
export function useSimsOnMap(mapRef: RefObject<maplibregl.Map | null>, readyRef: RefObject<boolean>): void {
  const path = usePathname();
  const shake = useArgos((s) => s.shakeRun);
  const look = useArgos((s) => s.shakeLook);
  const cities = useArgos((s) => s.cities);
  useEffect(() => {
    const map = readyRef.current ? mapRef.current : null;
    if (map) syncShake(map, onShakeScreen(path));
    // `look` : une demande de cadrage ; `shake` : le séisme joué a changé ; `cities` : les communes viennent d'arriver.
  }, [mapRef, readyRef, path, shake, look, cities]);

  const picking = useArgos(awaitsPoint);
  useEffect(() => {
    if (mapRef.current) markPicking(mapRef.current, picking);
  }, [mapRef, picking]);
}
