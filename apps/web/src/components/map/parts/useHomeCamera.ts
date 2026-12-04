"use client";

// ============================================================================
// components/map/parts/useHomeCamera.ts — la caméra de l'accueil
//
// L'accueil est le globe, la fenêtre des sections posée dessus. La caméra
// suit cette fenêtre (`launcherOpen`) et ce que la session a déjà vu
// (`homeLanded`, `homeCamera`) :
//  • première ouverture de la session : la Terre vue de l'espace, le Maroc au
//    centre de la partie que la fenêtre laisse libre ;
//  • fenêtre refermée depuis l'espace : la caméra descend sur le pays — c'est
//    le passage de l'accueil à la carte opérationnelle. Une fois posée, elle
//    ne remonte plus en orbite de la session ;
//  • fenêtre rouverte, ou refermée sans être partie de l'espace : la caméra
//    ne bouge pas, seule la marge glisse, pour que le centre de la vue reste
//    dans la partie visible ;
//  • retour à l'accueil : la vue qu'on y avait laissée (`homeCamera`), à
//    défaut le pays.
// Le redimensionnement et la bascule de langue (la fenêtre change de côté en
// arabe) recalculent la marge — et tout le cadrage de l'espace tant que
// personne n'a touché à la caméra.
//
// Partagé par la carte opérationnelle (`MapCanvas`) et le globe des rôles
// sans accès à la carte (`GlobeBackdrop`) : le même comportement, à l'image près.
// ============================================================================

import { useEffect, useRef, type RefObject } from "react";
import type maplibregl from "maplibre-gl";
import { useArgos } from "@/lib/store";
import { LAUNCHER_ID, launcherInset } from "@/lib/launcher";
import {
  NATIONAL_VIEW,
  NO_INSET,
  RELIEF_PITCH,
  homeStartView,
  sameCamera,
  sameInset,
  spaceView,
  startsInSpace,
  type CameraView,
  type Inset,
} from "@/lib/map/globe";
import { setHomeDescent } from "@/components/map/parts/homeDescent";

/** Durée de la descente de l'espace vers le pays, en millisecondes. */
const DESCENTE_MS = 1800;
/** Durée du glissement du globe quand la fenêtre s'ouvre ou se ferme sans descente, en millisecondes. */
const GLISSEMENT_MS = 450;
/** Le zoom de l'espace est recalculé au redimensionnement ; en deçà de cet écart, on ne bouge pas. */
const ECART_ZOOM = 0.01;

/** La caméra telle qu'elle est. */
function cameraDe(map: maplibregl.Map): CameraView {
  const c = map.getCenter();
  return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
}

function mouvementReduit(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
}

/**
 * Le cadrage d'ouverture d'une carte. L'accueil : l'espace à la première
 * ouverture de la session, ensuite la vue qu'on y a laissée ou le pays — la
 * marge de la fenêtre des sections quand elle est ouverte. Ailleurs, le pays.
 */
export function initialCamera(home: boolean, container: HTMLElement): { view: CameraView; padding: Inset } {
  if (!home) return { view: NATIONAL_VIEW, padding: NO_INSET };
  const st = useArgos.getState();
  const padding = st.launcherOpen ? launcherInset(container) : NO_INSET;
  return { view: homeStartView(st, container.clientWidth, container.clientHeight, padding), padding };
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
   * La caméra est partie de l'espace à ce montage et n'en est pas encore
   * descendue. Lu à la fermeture de la fenêtre : `closeLauncher` pose
   * `homeLanded` dans le même geste, le magasin ne dit donc plus d'où l'on part.
   */
  const depuisLEspace = useRef(false);
  /**
   * Le cadrage de l'espace posé ici, tant que la caméra n'en a pas bougé :
   * un redimensionnement refait alors le cadrage entier ; après un geste ou
   * un vol, il ne touche qu'à la marge. On compare la caméra elle-même à ce
   * cadrage plutôt que d'écouter ses départs : `map.resize()` émet aussi un
   * `movestart`, sans que rien n'ait bougé.
   */
  const pose = useRef<CameraView | null>(null);
  /**
   * La marge que vise un glissement en cours. Tant qu'il dure, `getPadding()`
   * rend une valeur intermédiaire : comparée à elle, la marge voulue paraîtrait
   * différente et un saut couperait le glissement.
   */
  const cibleMarge = useRef<Inset | null>(null);
  /** Le cadrage que vise la descente en cours, `null` hors descente. */
  const descente = useRef<CameraView | null>(null);

  // Au montage : d'où part la caméra (`initialCamera` l'a déjà posée).
  // Puis, à chaque arrêt de la caméra une fois posée sur le pays, la vue est
  // gardée : revenir à l'accueil la retrouve. Jamais la vue de l'espace, qui
  // n'est montrée qu'une fois.
  useEffect(() => {
    const map = mapRef.current;
    if (!home || !map) return;
    depuisLEspace.current = startsInSpace(useArgos.getState());
    pose.current = depuisLEspace.current ? cameraDe(map) : null;
    const garder = () => {
      if (depuisLEspace.current || descente.current) return;
      useArgos.getState().setHomeCamera(cameraDe(map));
    };
    map.on("moveend", garder);
    return () => {
      map.off("moveend", garder);
      // Quitter l'accueil en pleine descente : la vue gardée est celle où
      // la caméra allait.
      if (descente.current) useArgos.getState().setHomeCamera(descente.current);
      descente.current = null;
      setHomeDescent(false);
    };
  }, [home, mapRef]);

  // Ouverture / fermeture de la fenêtre des sections.
  useEffect(() => {
    const prec = avant.current;
    avant.current = launcherOpen;
    const map = mapRef.current;
    const host = containerRef.current;
    if (!home || !map || !host || prec === null || prec === launcherOpen) return;
    const reduit = mouvementReduit();
    const map3d = useArgos.getState().map3d;
    if (!launcherOpen) {
      pose.current = null;
      cibleMarge.current = null;
      if (depuisLEspace.current) {
        // Descente sur le pays — inclinée si la vue « 3D » est demandée : sous
        // la fenêtre, le globe ne s'inclinait pas (`apply3d`), il prend ici
        // l'inclinaison du recentrage. `essential: false` : sous « réduire les
        // animations », MapLibre saute ; on le fait nous-mêmes, sans l'attendre.
        depuisLEspace.current = false;
        const cible: CameraView = { ...NATIONAL_VIEW, pitch: map3d ? RELIEF_PITCH : NATIONAL_VIEW.pitch };
        if (reduit) {
          map.jumpTo({ ...cible, padding: NO_INSET });
          return;
        }
        map.flyTo({ ...cible, padding: NO_INSET, duration: DESCENTE_MS, essential: false });
        // Abonné APRÈS le départ : `flyTo` arrête d'abord le mouvement en cours,
        // dont la fin ne doit pas passer pour celle de la descente. Un geste
        // de l'opérateur l'interrompt : c'est aussi une fin.
        descente.current = cible;
        setHomeDescent(true);
        map.once("moveend", () => {
          descente.current = null;
          setHomeDescent(false);
          useArgos.getState().setHomeCamera(cameraDe(map));
        });
      } else {
        // Déjà sur le pays : la vue reste, la marge s'efface — et la vue « 3D »
        // reprend l'inclinaison que la fenêtre retenait.
        const opts: maplibregl.EaseToOptions = { padding: NO_INSET, duration: reduit ? 0 : GLISSEMENT_MS, essential: false };
        if (map3d && map.getPitch() < RELIEF_PITCH - 1) opts.pitch = RELIEF_PITCH;
        map.easeTo(opts);
      }
    } else {
      // Fenêtre rouverte : la caméra reste où elle est, seul le centre de la
      // vue glisse dans la partie libre.
      const padding = launcherInset(host);
      cibleMarge.current = padding;
      map.easeTo({ padding, duration: reduit ? 0 : GLISSEMENT_MS, essential: false });
    }
  }, [home, launcherOpen, mapRef, containerRef]);

  // Fenêtre ouverte : la marge suit la taille du conteneur et de la fenêtre,
  // et le côté où elle se pose (à droite en arabe).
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
      // La marge de référence : celle que vise le glissement en cours, sinon
      // celle de la carte.
      const actuelle = map.isEasing() && cibleMarge.current ? cibleMarge.current : map.getPadding();
      if (pose.current && sameCamera(cameraDe(map), pose.current)) {
        const v = spaceView(host.clientWidth, host.clientHeight, padding);
        if (sameInset(padding, actuelle) && Math.abs(map.getZoom() - v.zoom) < ECART_ZOOM) return;
        map.jumpTo({ ...v, padding });
        pose.current = cameraDe(map);
        cibleMarge.current = padding;
      } else if (!sameInset(padding, actuelle)) {
        map.jumpTo({ padding });
        cibleMarge.current = padding;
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
    // Bascule de langue : `dir` change sur <html>, la fenêtre passe de l'autre
    // côté sans changer de taille — l'observateur de taille n'en voit rien. Le
    // nouveau côté se mesure une fois la mise en page refaite.
    let rafLangue = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(rafLangue);
      rafLangue = requestAnimationFrame(() => (rafLangue = requestAnimationFrame(recadrer)));
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["dir", "lang"] });
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(rafLangue);
      ro.disconnect();
      mo.disconnect();
    };
  }, [home, launcherOpen, mapRef, containerRef]);
}
