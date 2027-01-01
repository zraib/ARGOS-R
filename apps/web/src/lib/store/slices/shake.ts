// ============================================================================
// lib/store/slices/shake.ts — séisme simulé : un épicentre, une magnitude, une
// profondeur, et les zones d'égale intensité qu'ils donnent (ADR 0104)
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
//
// L'équation se calcule d'un trait : il n'y a pas de bouton « Lancer ». Chaque
// réglage redonne le séisme joué, et la carte le suit. Ouvert depuis une fiche
// du registre, le simulateur joue son hypothèse et le résultat s'enregistre
// dessus. `simPicking` est commun aux modèles qui attendent un point de la
// carte : la carte n'a qu'une question à poser, quel que soit le modèle.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { QUAKE_DEFAULTS, computeQuake, setupOf, tidy, type QuakeRun, type QuakeSetup } from "@/lib/quake/result";
import type { Scenario } from "@/lib/scenarios";

/** Le modèle qui attend un point de la carte. */
export type SimPick = "shake" | "leak";

export interface ShakeSlice {
  /** Un modèle attend un point : le prochain clic sur la carte le lui donne. */
  simPicking: SimPick | null;
  setSimPicking: (v: SimPick | null) => void;
  /** Le point cliqué, remis au modèle qui l'attendait. */
  pickSimPoint: (ll: [number, number]) => void;

  shakeEpicentre: [number, number] | null;
  shakeSetup: QuakeSetup;
  /** Le séisme joué : recalculé à chaque réglage, `null` tant qu'aucun épicentre n'est posé. */
  shakeRun: QuakeRun | null;
  /**
   * Le scénario du registre dont on joue l'hypothèse : ses réglages et son lieu
   * sont alors ceux de la fiche, et le résultat s'enregistre dessus. `null` :
   * calcul libre.
   */
  shakeFor: string | null;
  /** Le calcul dont le résultat est déjà sur la fiche : l'écran ne propose pas de l'enregistrer deux fois. */
  shakeSaved: QuakeRun | null;
  /** La carte est priée de venir sur le séisme ; elle éteint la demande en la servant. */
  shakeLook: boolean;
  lookAtShake: (v: boolean) => void;
  markShakeSaved: (run: QuakeRun) => void;
  /** Charge l'hypothèse d'un scénario (ou la quitte, avec `null`). */
  playShakeScenario: (s: Pick<Scenario, "id" | "params" | "place"> | null) => void;
  /** Attache le calcul en cours à la fiche qu'on vient d'en tirer, sans rien effacer. */
  attachShakeScenario: (id: string) => void;
  setShakeEpicentre: (ll: [number, number] | null) => void;
  setShakeSetup: (patch: Partial<QuakeSetup>) => void;
  /** Pose d'un coup un séisme entier : un séisme de référence qu'on rejoue. */
  playShake: (epicentre: [number, number], setup: QuakeSetup) => void;
  clearShake: () => void;
}

const played = (epicentre: [number, number] | null, setup: QuakeSetup): QuakeRun | null => (epicentre ? computeQuake(epicentre, setup) : null);

export const createShakeSlice: StateCreator<ArgosState, [], [], ShakeSlice> = (set, get) => ({
  simPicking: null,
  setSimPicking: (v) => set({ simPicking: v }),
  pickSimPoint: (ll) => {
    const waiting = get().simPicking;
    set({ simPicking: null });
    if (waiting === "shake") get().setShakeEpicentre(ll);
    else if (waiting === "leak") get().setLeakPoint(ll);
  },

  shakeEpicentre: null,
  shakeSetup: QUAKE_DEFAULTS,
  shakeRun: null,
  shakeFor: null,
  shakeSaved: null,
  shakeLook: false,

  lookAtShake: (v) => set({ shakeLook: v }),
  markShakeSaved: (run) => set({ shakeSaved: run }),
  playShakeScenario: (s) => {
    const st = get();
    if (!s) {
      // Quitter la fiche garde ses réglages et son épicentre : on part d'eux pour jouer librement.
      if (st.shakeFor !== null) set({ shakeFor: null });
      return;
    }
    // Ce que la fiche ne dit pas prend les valeurs de départ du simulateur, pas celles du dernier essai : une fiche se calcule toujours pareil.
    const setup = setupOf(s.params, QUAKE_DEFAULTS);
    const epicentre: [number, number] = [s.place.ll[0], s.place.ll[1]];
    const same = JSON.stringify([setup, epicentre]) === JSON.stringify([st.shakeSetup, st.shakeEpicentre]);
    if (s.id === st.shakeFor && same) return;
    set({ shakeFor: s.id, shakeLook: true, simPicking: null, ...(same ? {} : { shakeSetup: setup, shakeEpicentre: epicentre, shakeRun: played(epicentre, setup), shakeSaved: null }) });
  },
  attachShakeScenario: (id) => set({ shakeFor: id }),
  setShakeEpicentre: (ll) => set((s) => ({ shakeEpicentre: ll, shakeRun: played(ll, s.shakeSetup), shakeSaved: null, simPicking: null, shakeLook: ll !== null })),
  setShakeSetup: (patch) =>
    set((s) => {
      const shakeSetup = tidy({ ...s.shakeSetup, ...patch });
      if (JSON.stringify(shakeSetup) === JSON.stringify(s.shakeSetup)) return {};
      return { shakeSetup, shakeRun: played(s.shakeEpicentre, shakeSetup), shakeSaved: null };
    }),
  playShake: (epicentre, setup) => {
    const shakeSetup = tidy(setup);
    set({ shakeEpicentre: epicentre, shakeSetup, shakeRun: played(epicentre, shakeSetup), shakeSaved: null, shakeFor: null, simPicking: null, shakeLook: true });
  },
  clearShake: () => set({ shakeEpicentre: null, shakeRun: null, shakeSaved: null, shakeFor: null, simPicking: null }),
});
