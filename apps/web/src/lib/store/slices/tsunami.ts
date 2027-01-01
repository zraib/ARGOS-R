// ============================================================================
// lib/store/slices/tsunami.ts — tsunami : une faille qui rompt, la vague qui
// traverse, ce qu'elle fait à la côte (ADR 0101)
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
//
// La source est une faille connue du golfe de Cadix ou un séisme libre posé
// sur la carte. Le calcul tient sur le poste, sur la bathymétrie embarquée,
// dans un fil à part : rien ne part vers un service, rien n'est demandé à un
// fournisseur de cartes, et l'écran reste fluide pendant que la vague avance.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { startTsunami } from "@/lib/tsunami/remote";
import type { TsunamiPhase, TsunamiView } from "@/lib/tsunami/run";
import type { Scenario } from "@/lib/scenarios";
import { setupOf } from "@/lib/tsunami/result";
import { DIP_OF, TSUNAMI_DEFAULTS, sourceOf, type TsunamiSetup } from "@/lib/tsunami/source";

/** Ce qui empêche le calcul : pas d'épicentre, grille absente, source à terre ou hors du domaine. */
export type TsunamiError = "epicentre" | "bathymetry" | "dry";

export interface TsunamiSlice {
  /** L'épicentre d'un séisme libre. */
  tsunamiEpicentre: [number, number] | null;
  /** Le prochain clic sur la carte pose l'épicentre. */
  tsunamiArming: boolean;
  tsunamiSetup: TsunamiSetup;
  /** Le calcul en cours ou fini ; mutable, partagé par référence : `tsunamiFrames` signale ses changements. */
  tsunamiSim: TsunamiView | null;
  tsunamiFrames: number;
  tsunamiPhase: TsunamiPhase | null;
  tsunamiBusy: boolean;
  tsunamiError: TsunamiError | null;
  tsunamiProgress: number;
  tsunamiPlaying: boolean;
  /** La ville du littoral choisie dans le panneau : la carte y va et dit ce qui l'attend. */
  tsunamiFocus: string | null;
  /**
   * Le scénario du registre dont on joue l'hypothèse : ses réglages sont alors
   * ceux de la fiche, et le résultat s'enregistre dessus. `null` : calcul libre.
   */
  tsunamiFor: string | null;
  /** L'hypothèse que le calcul affiché a jouée : ce qu'on en enregistre est ce qui a été calculé, même si l'écran a bougé depuis. */
  tsunamiPlayed: { setup: TsunamiSetup; epicentre: [number, number] | null } | null;
  /** Le calcul dont le résultat est déjà sur la fiche : l'écran ne propose pas de l'enregistrer deux fois. */
  tsunamiSaved: TsunamiView | null;
  markTsunamiSaved: (run: TsunamiView) => void;
  /** L'écran du simulateur demande à la carte de venir sur la source ; la carte éteint la demande en la servant. */
  tsunamiLook: boolean;
  lookAtTsunami: (v: boolean) => void;
  focusTsunamiTown: (id: string | null) => void;
  /** Charge l'hypothèse d'un scénario (ou la quitte, avec `null`) ; un calcul en cours s'efface. */
  playTsunamiScenario: (s: Pick<Scenario, "id" | "params"> | null) => void;
  /** Attache le calcul en cours à la fiche qu'on vient d'en tirer, sans rien effacer. */
  attachTsunamiScenario: (id: string) => void;
  setTsunamiArming: (v: boolean) => void;
  setTsunamiEpicentre: (ll: [number, number] | null) => void;
  setTsunamiSetup: (patch: Partial<TsunamiSetup>) => void;
  runTsunami: () => Promise<void>;
  clearTsunami: () => void;
  setTsunamiProgress: (p: number) => void;
  setTsunamiPlaying: (v: boolean) => void;
}

/** Le dernier calcul demandé : un calcul effacé ou remplacé pendant qu'il démarrait ne doit pas s'installer. */
let ticket = 0;

export const createTsunamiSlice: StateCreator<ArgosState, [], [], TsunamiSlice> = (set, get) => ({
  tsunamiEpicentre: null,
  tsunamiArming: false,
  tsunamiSetup: TSUNAMI_DEFAULTS,
  tsunamiSim: null,
  tsunamiFrames: 0,
  tsunamiPhase: null,
  tsunamiBusy: false,
  tsunamiError: null,
  tsunamiProgress: 0,
  tsunamiPlaying: false,
  tsunamiFocus: null,
  tsunamiFor: null,
  tsunamiLook: false,
  tsunamiSaved: null,
  tsunamiPlayed: null,

  markTsunamiSaved: (run) => set({ tsunamiSaved: run }),
  lookAtTsunami: (v) => set({ tsunamiLook: v }),
  focusTsunamiTown: (id) => set({ tsunamiFocus: id }),
  playTsunamiScenario: (s) => {
    const st = get();
    if (!s) {
      // Quitter la fiche garde ses réglages : on part d'eux pour jouer librement.
      if (st.tsunamiFor !== null) set({ tsunamiFor: null });
      return;
    }
    const next = setupOf(s.params);
    const same = JSON.stringify([next.setup, next.epicentre]) === JSON.stringify([st.tsunamiSetup, st.tsunamiEpicentre]);
    if (s.id === st.tsunamiFor && same) return;
    // Un calcul fait sous une autre hypothèse n'est pas celui de cette fiche.
    if (!same) st.clearTsunami();
    set({ tsunamiFor: s.id, tsunamiSetup: next.setup, tsunamiEpicentre: next.epicentre, tsunamiArming: false });
  },
  attachTsunamiScenario: (id) => set({ tsunamiFor: id }),
  setTsunamiArming: (v) => set({ tsunamiArming: v }),
  setTsunamiEpicentre: (ll) => set({ tsunamiEpicentre: ll, tsunamiArming: false, tsunamiError: null }),
  // Changer de mécanisme propose le pendage qui va avec ; il reste réglable.
  setTsunamiSetup: (patch) =>
    set((s) => ({
      tsunamiSetup: { ...s.tsunamiSetup, ...patch, ...(patch.mechanism && patch.dipDeg === undefined && patch.mechanism !== s.tsunamiSetup.mechanism ? { dipDeg: DIP_OF[patch.mechanism] } : {}) },
      tsunamiArming: patch.fault !== undefined && patch.fault !== "custom" ? false : s.tsunamiArming,
      tsunamiError: null,
    })),
  clearTsunami: () => {
    ticket++;
    get().tsunamiSim?.abort();
    set({ tsunamiSim: null, tsunamiSaved: null, tsunamiPlayed: null, tsunamiFrames: 0, tsunamiPhase: null, tsunamiBusy: false, tsunamiError: null, tsunamiPlaying: false, tsunamiProgress: 0, tsunamiFocus: null });
  },
  setTsunamiProgress: (p) => set({ tsunamiProgress: Math.min(1, Math.max(0, p)) }),
  setTsunamiPlaying: (v) => set((s) => ({ tsunamiPlaying: v && s.tsunamiSim !== null, tsunamiProgress: v && s.tsunamiProgress >= 1 ? 0 : s.tsunamiProgress })),

  runTsunami: async () => {
    const s0 = get();
    if (s0.tsunamiBusy) return;
    const source = sourceOf(s0.tsunamiSetup, s0.tsunamiEpicentre);
    if (!source) {
      set({ tsunamiError: "epicentre" });
      return;
    }
    s0.tsunamiSim?.abort();
    set({ tsunamiBusy: true, tsunamiError: null, tsunamiSim: null, tsunamiSaved: null, tsunamiPlayed: { setup: s0.tsunamiSetup, epicentre: s0.tsunamiEpicentre }, tsunamiFrames: 0, tsunamiPhase: "source", tsunamiPlaying: false, tsunamiProgress: 0, tsunamiArming: false, tsunamiFocus: null });
    const mine = ++ticket;
    let run: TsunamiView;
    try {
      run = await startTsunami(source, s0.tsunamiSetup.horizonH * 3600, (r) => {
        if (get().tsunamiSim !== r) return;
        // La lecture part avec la première image de la vague ; une source à terre ne lève rien, et l'écran le dit.
        const starts = r.phase === "wave" && get().tsunamiPhase !== "wave" && get().tsunamiPhase !== "done";
        set({
          tsunamiFrames: r.frames.length,
          tsunamiPhase: r.phase,
          ...(starts ? { tsunamiPlaying: true } : {}),
          ...(r.done && !r.wet ? { tsunamiError: "dry" as const } : {}),
          ...(r.done || r.aborted ? { tsunamiBusy: false } : {}),
        });
      });
    } catch {
      if (mine === ticket) set({ tsunamiError: "bathymetry", tsunamiBusy: false, tsunamiPhase: null });
      return;
    }
    if (mine !== ticket) {
      run.abort();
      return;
    }
    set({ tsunamiSim: run });
  },
});
