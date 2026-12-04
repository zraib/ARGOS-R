"use client";

// ============================================================================
// components/map/parts/useHomeCamera.ts — la caméra de l'accueil
//
// L'accueil est le globe vu de l'espace, la fenêtre des sections posée
// dessus. La caméra suit cette fenêtre (`launcherOpen`) :
//  • ouverte au montage : la Terre entière, Maroc au centre de la partie que
//    la fenêtre laisse libre ;
//  • refermée : la caméra descend sur le pays (cadrage national), d'où
//    qu'elle soit — c'est le passage de l'accueil à la carte opérationnelle ;
//  • rouverte : la caméra ne bouge pas, seule la marge glisse, pour que le
//    centre de la vue reste dans la partie visible.
// Le redimensionnement recalcule la marge — et tout le cadrage de l'espace
// tant que personne n'a touché à la caméra.
//
// Partagé par la carte opérationnelle (`MapCanvas`) et le globe des rôles
// sans accès à la carte (`GlobeBackdrop`) : le même comportement, à l'image près.
// ============================================================================

import { useEffect, useRef, type RefObject } from "react";
import type maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { LAUNCHER_ID, launcherInset } from "@/lib/launcher";
import { NATIONAL_VIEW, NO_INSET, sameInset, spaceView, type CameraView, type Inset } from "@/lib/map/globe";

/** Durée de la descente de l'espace vers le pays, en millisecondes. */
const DESCENTE_MS = 2300;
/** Durée du glissement du globe quand la fenêtre se rouvre, en millisecondes. */
const GLISSEMENT_MS = 450;
/** Le zoom de l'espace est recalculé au redimensionnement ; en deçà de cet écart, on ne bouge pas. */
const ECART_ZOOM = 0.01;

function mouvementReduit(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
}

/**
 * Le cadrage d'ouverture d'une carte : l'espace quand c'est l'accueil et que
 * la fenêtre des sections est ouverte, le pays sinon.
 */
export function initialCamera(home: boolean, container: HTMLElement): { view: CameraView; padding: Inset } {
  if (home && useArgos.getState().launcherOpen) {
    const padding = launcherInset(container);
    return { view: spaceView(container.clientWidth, container.clientHeight, padding), padding };
  }
  return { view: NATIONAL_VIEW, padding: NO_INSET };
}

/**
 * Branche la caméra de la carte sur la fenêtre des sections. À appeler APRÈS
 * l'effet qui crée la carte : les effets s'exécutent dans l'ordre, la carte
 * existe donc quand ceux-ci tournent.
 */
export function useHomeCamera(mapRef: RefObject<maplibregl.Map | null>, containerRef: RefObject<HTMLElement | null>, home: boolean): void {
  const launcherOpen = useArgos((s) => s.launcherOpen);
  /** État de la fenêtre au passage précédent : seul un CHANGEMENT déplace la caméra. */
  const avant = useRef<boolean | null>(null);
  /**
   * La caméra est-elle encore sur le cadrage de l'espace posé ici ? Tant que
   * personne n'y a touché, un redimensionnement refait le cadrage entier ;
   * après, il ne touche qu'à la marge.
   */
  const auRepos = useRef(home && useArgos.getState().launcherOpen);
  /** Vrai pendant nos propres appels de caméra : le geste de l'opérateur se distingue du nôtre. */
  const nous = useRef(false);

  const piloter = (fn: () => void) => {
    nous.current = true;
    try {
      fn();
    } finally {
      nous.current = false;
    }
  };

  // Un geste de l'opérateur (ou un recentrage demandé ailleurs) sort la
  // caméra du cadrage d'accueil.
  useEffect(() => {
    const map = mapRef.current;
    if (!home || !map) return;
    const surDepart = () => {
      if (!nous.current) auRepos.current = false;
    };
    map.on("movestart", surDepart);
    return () => {
      map.off("movestart", surDepart);
    };
  }, [home, mapRef]);

  // Ouverture / fermeture de la fenêtre des sections.
  useEffect(() => {
    const prec = avant.current;
    avant.current = launcherOpen;
    const map = mapRef.current;
    const host = containerRef.current;
    if (!home || !map || !host || prec === null || prec === launcherOpen) return;
    if (!launcherOpen) {
      // Descente sur le pays. `essential: false` : sous « réduire les
      // animations », MapLibre saute ; on le fait nous-mêmes, sans l'attendre.
      auRepos.current = false;
      const cible = { ...NATIONAL_VIEW, padding: NO_INSET };
      piloter(() => (mouvementReduit() ? map.jumpTo(cible) : map.flyTo({ ...cible, duration: DESCENTE_MS, essential: false })));
    } else {
      // Fenêtre rouverte : la caméra reste où elle est, seul le centre de la
      // vue glisse dans la partie libre.
      const padding = launcherInset(host);
      piloter(() => map.easeTo({ padding, duration: mouvementReduit() ? 0 : GLISSEMENT_MS, essential: false }));
    }
  }, [home, launcherOpen, mapRef, containerRef]);

  // Fenêtre ouverte : la marge suit la taille du conteneur et de la fenêtre.
  useEffect(() => {
    const map = mapRef.current;
    const host = containerRef.current;
    if (!home || !launcherOpen || !map || !host) return;
    const ro = new ResizeObserver(() => recadrer());
    let fenetre: HTMLElement | null = null;
    const suivreFenetre = () => {
      const el = document.getElementById(LAUNCHER_ID);
      if (el === fenetre) return;
      if (fenetre) ro.unobserve(fenetre);
      fenetre = el;
      if (el) ro.observe(el);
    };
    const recadrer = () => {
      suivreFenetre();
      const padding = launcherInset(host);
      if (auRepos.current) {
        const v = spaceView(host.clientWidth, host.clientHeight, padding);
        if (sameInset(padding, map.getPadding()) && Math.abs(map.getZoom() - v.zoom) < ECART_ZOOM) return;
        piloter(() => map.jumpTo({ ...v, padding }));
      } else if (!sameInset(padding, map.getPadding())) {
        piloter(() => map.jumpTo({ padding }));
      }
    };
    ro.observe(host);
    // La fenêtre peut se poser une image après la carte : on la cherche
    // encore quelques images avant de s'en remettre à l'observateur.
    let essais = 0;
    let raf = requestAnimationFrame(function chercher() {
      recadrer();
      if (!fenetre && ++essais < 30) raf = requestAnimationFrame(chercher);
    });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [home, launcherOpen, mapRef, containerRef]);
}
