// ============================================================================
// lib/store/slices/ui.ts — coquille : langue, thème, navigation, toasts, assistant de déclaration, Copilot
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import type {
  Incident,
  Lang,
  } from "@/lib/types";
import type { Dict } from "@/lib/i18n/translations";
import type { ModulesDict } from "@/lib/i18n/modules";
import { FR_DICT } from "@/lib/i18n/translations.fr";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { loadLangResources } from "@/lib/i18n/loader";
import {
  THEME_KEY,
  LANG_KEY,
  SOUNDS_KEY,
  DEFAULT_SOUNDS,
  SoundPrefs,
  toastTimerRef,
  toastDuration,
} from "@/lib/store/shared";

/** Vue de caméra de la carte (MapLibre `jumpTo`). */
export interface HomeCamera {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface UiSlice {
  lang: Lang;
  /**
   * Dictionnaires de la langue ACTIVE, portés par l'état (F-11).
   *
   * Seul le français est lié statiquement ; les autres langues arrivent par
   * import dynamique à la bascule. `setLang` committe dictionnaire ET langue
   * dans un même set() : `dir="rtl"` ne peut donc jamais s'appliquer avant
   * l'arrivée des libellés arabes.
   */
  dict: Dict;
  modulesDict: ModulesDict;
  dark: boolean;
  sbOpen: boolean;
  /**
   * Tiroir de navigation MOBILE (< lg), distinct de `sbOpen`.
   *
   * Sur grand écran, `sbOpen` replie le menu de section sans jamais le masquer.
   * Sur mobile il n'y a pas la place : la navigation devient un tiroir posé
   * PAR-DESSUS le contenu, fermé par défaut. Deux états séparés, car un
   * opérateur qui replie sa barre au bureau ne doit pas retrouver son tiroir
   * ouvert sur téléphone.
   */
  navOpen: boolean;
  toast: string | null;
  wizOpen: boolean;
  /** true = la modale Copilot général est ouverte (⌘K / Ctrl+K) */
  copilotOpen: boolean;
  /** Incident en cours d'édition dans l'assistant (null = création). */
  wizEdit: Incident | null;
  /** Coordonnées [lng, lat] pré-remplies quand le wizard est ouvert depuis la carte */
  wizInitLL: [number, number] | null;
  /** Signatures sonores activées sur ce poste (messages, autres notifications). */
  sounds: SoundPrefs;
  /**
   * Fenêtre des quatre sections posée sur le globe de l'accueil.
   *
   * Ouverte à l'ouverture de session et à chaque clic sur le logo ; une fois
   * refermée, elle le reste pour l'onglet : revenir à l'accueil par « Précédent »
   * retrouve le globe tel qu'on l'a laissé.
   */
  launcherOpen: boolean;
  /**
   * La caméra de l'accueil est déjà descendue sur le Maroc pendant cette
   * session. Tant que c'est faux, l'accueil s'ouvre sur la Terre vue de
   * l'espace ; ensuite, rouvrir la fenêtre des sections garde la vue en cours.
   */
  homeLanded: boolean;
  openLauncher: () => void;
  /** Referme la fenêtre ; la caméra descend sur le Maroc si ce n'est déjà fait. */
  closeLauncher: () => void;
  /** Quitter l'accueil vaut atterrissage (`AppFrame`) : le retour ne repart pas de l'espace. */
  markHomeLanded: () => void;
  /**
   * Dernière vue de la caméra de l'accueil, gardée en quittant l'accueil :
   * y revenir (« Précédent », logo) retrouve le globe tel qu'on l'a laissé.
   * `null` en début de session.
   */
  homeCamera: HomeCamera | null;
  setHomeCamera: (cam: HomeCamera | null) => void;
  setLang: (lang: Lang) => void;
  setSound: (kind: keyof SoundPrefs, on: boolean) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  toggleNav: () => void;
  closeNav: () => void;
  showToast: (msg: string) => void;
  /** Referme le toast affiché, sans attendre son délai. */
  dismissToast: () => void;
  openWizard: (initLL?: [number, number]) => void;
  /** Ouvre l'assistant en mode édition (pré-rempli depuis un incident existant). */
  openWizardEdit: (inc: Incident) => void;
  closeWizard: () => void;
  /** Ouvre/ferme la modale Copilot général (⌘K). */
  openCopilot: () => void;
  closeCopilot: () => void;
  toggleCopilot: () => void;
}

export const createUiSlice: StateCreator<ArgosState, [], [], UiSlice> = (set, get) => ({
  lang: "fr",
  dict: FR_DICT,
  modulesDict: FR_MODULES,
  dark: true,
  sbOpen: true,
  navOpen: false,
  toast: null,
  wizOpen: false,
  copilotOpen: false,
  wizEdit: null,
  wizInitLL: null,
  sounds: DEFAULT_SOUNDS,
  launcherOpen: true,
  homeLanded: false,
  openLauncher: () => set({ launcherOpen: true }),
  closeLauncher: () => set({ launcherOpen: false, homeLanded: true }),
  markHomeLanded: () => set({ homeLanded: true }),
  homeCamera: null,
  setHomeCamera: (cam) => set({ homeCamera: cam }),
  setSound: (kind, on) =>
    set((s) => {
      const sounds = { ...s.sounds, [kind]: on };
      if (typeof window !== "undefined") localStorage.setItem(SOUNDS_KEY, JSON.stringify(sounds));
      return { sounds };
    }),
  setLang: (lang) => {
    if (typeof window !== "undefined") localStorage.setItem(LANG_KEY, lang);
    // Chargement PUIS commit : tant que le dictionnaire demandé n'est pas là,
    // rien ne bouge (ni libellés, ni direction RTL). En cas d'échec réseau on
    // reste simplement sur la langue courante — jamais d'interface muette.
    void loadLangResources(lang)
      .then((res) => set({ lang, dict: res.dict, modulesDict: res.modules }))
      .catch(() => {});
  },
  toggleTheme: () => {
    const dark = !get().dark;
    if (typeof window !== "undefined") {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
      document.documentElement.classList.toggle("dark", dark);
    }
    set({ dark });
  },
  toggleSidebar: () => set((s) => ({ sbOpen: !s.sbOpen })),
  toggleNav: () => set((s) => ({ navOpen: !s.navOpen })),
  closeNav: () => set({ navOpen: false }),
  showToast: (msg) => {
    clearTimeout(toastTimerRef.current);
    set({ toast: msg });
    toastTimerRef.current = setTimeout(() => set({ toast: null }), toastDuration(msg));
  },
  dismissToast: () => {
    clearTimeout(toastTimerRef.current);
    set({ toast: null });
  },
  openWizard: (initLL) => set({ wizOpen: true, wizInitLL: initLL ?? null, wizEdit: null }),
  openWizardEdit: (inc) => set({ wizOpen: true, wizInitLL: null, wizEdit: inc }),
  closeWizard: () => set({ wizOpen: false, wizInitLL: null, wizEdit: null }),
  openCopilot: () => set({ copilotOpen: true }),
  closeCopilot: () => set({ copilotOpen: false }),
  toggleCopilot: () => set((s) => ({ copilotOpen: !s.copilotOpen })),
});
