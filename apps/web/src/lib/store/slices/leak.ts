// ============================================================================
// lib/store/slices/leak.ts — le panache d'une HYPOTHÈSE : un point, une
// substance, une ampleur, un vent qu'on donne (ADR 0105)
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
//
// Le serveur trace ; il n'y a pas de bouton « Lancer ». Chaque réglage repose
// la question, et la carte suit la dernière réponse. Le panache d'une hypothèse
// ne se montre que sur l'écran du simulateur : en le quittant, la carte le
// rend, et l'hypothèse attend qu'on y revienne. Celui d'un incident en cours
// (`plumeIncidentId`, tranche `nrbc`) passe avant : la carte n'en trace qu'un.
// ============================================================================

import type { StateCreator } from "zustand";
import { api, loadMyPermissions } from "@/lib/api";
import { LEAK_DEFAULTS, queryOf, setupOf, tidy, type PlumeModel, type LeakRun, type LeakSetup } from "@/lib/nrbc/leak";
import { mayRead } from "@/lib/permissions";
import type { Scenario } from "@/lib/scenarios";
import type { ArgosState } from "@/lib/store";

export interface LeakSlice {
  /** Le point du rejet ; `null` tant qu'il n'est pas posé. */
  leakPoint: [number, number] | null;
  leakSetup: LeakSetup;
  /** Le dernier panache rendu pour l'hypothèse ; `null` tant qu'aucun point n'est posé. */
  leakRun: LeakRun | null;
  /** Une question est en route vers le serveur. */
  leakBusy: boolean;
  /** La dernière question n'a rien rendu : l'écran le dit, avec de quoi la reposer. */
  leakFailed: boolean;
  /** Le référentiel qu'on retient ; `null` : celui qui parle de la substance quand il existe, sinon l'ATP-45. */
  leakLead: PlumeModel | null;
  /**
   * Le scénario du registre dont on joue l'hypothèse : ses réglages et son
   * point sont alors ceux de la fiche, et le résultat s'enregistre dessus.
   * `null` : calcul libre.
   */
  leakFor: string | null;
  /** Le calcul dont le résultat est déjà sur la fiche, et sous quel référentiel. */
  leakSaved: { run: LeakRun; model: PlumeModel } | null;
  /** L'écran du simulateur est ouvert sur l'hypothèse : la carte montre son panache. */
  leakShown: boolean;

  /** L'écran s'ouvre sur l'hypothèse (ou y revient) : son panache reparaît, recalculé. */
  showLeak: () => void;
  /** L'écran se ferme, ou passe à un incident : la carte rend le panache de l'hypothèse, qui reste posée. */
  hideLeak: () => void;
  setLeakPoint: (ll: [number, number] | null) => void;
  setLeakSetup: (patch: Partial<LeakSetup>) => void;
  setLeakLead: (model: PlumeModel | null) => void;
  /** Charge l'hypothèse d'un scénario (ou la quitte, avec `null`). */
  playLeakScenario: (s: Pick<Scenario, "id" | "params" | "place"> | null) => void;
  /**
   * Part de la fiche d'une substance (ADR 0109) : l'hypothèse redevient libre,
   * prend cette substance, et la carte attend le point du rejet s'il n'est pas posé.
   */
  leakFromSubstance: (id: string, name: string) => void;
  /** Attache le calcul en cours à la fiche qu'on vient d'en tirer, sans rien effacer. */
  attachLeakScenario: (id: string) => void;
  markLeakSaved: (run: LeakRun, model: PlumeModel) => void;
  /** Repose la question au serveur, telle que l'hypothèse la pose maintenant. */
  runLeak: () => Promise<void>;
  clearLeak: () => void;
}

/** Le rang de la dernière question posée : une réponse plus ancienne est ignorée. */
let asked = 0;
/** Un curseur qu'on fait glisser pose vingt questions : on attend qu'il s'arrête. */
let settle: ReturnType<typeof setTimeout> | null = null;
const SETTLE_MS = 140;

export const createLeakSlice: StateCreator<ArgosState, [], [], LeakSlice> = (set, get) => {
  const soon = () => {
    if (settle) clearTimeout(settle);
    settle = setTimeout(() => {
      settle = null;
      void get().runLeak();
    }, SETTLE_MS);
  };
  /** La carte ne trace qu'un panache : celui d'un incident passe avant celui de l'hypothèse. */
  const onMap = (): boolean => get().leakShown && get().plumeIncidentId === null;

  return {
    leakPoint: null,
    leakSetup: LEAK_DEFAULTS,
    leakRun: null,
    leakBusy: false,
    leakFailed: false,
    leakLead: null,
    leakFor: null,
    leakSaved: null,
    leakShown: false,

    showLeak: () => {
      const st = get();
      // L'incident dont on regardait le panache s'efface devant l'hypothèse : l'écran n'en montre qu'un.
      if (st.plumeIncidentId !== null) st.hidePlume();
      set({ leakShown: true, plumeData: st.leakRun?.view ?? null });
      if (st.leakPoint) void get().runLeak();
    },
    hideLeak: () => {
      asked++;
      if (settle) clearTimeout(settle);
      settle = null;
      const st = get();
      set({ leakShown: false, leakBusy: false, simPicking: st.simPicking === "leak" ? null : st.simPicking, ...(st.plumeIncidentId === null ? { plumeData: null } : {}) });
    },
    setLeakPoint: (ll) => {
      set((s) => ({ leakPoint: ll, leakSaved: null, simPicking: null, ...(ll ? {} : { leakRun: null, leakFailed: false, ...(onMap() ? { plumeData: null } : {}) }), ...(s.leakFor && !ll ? { leakFor: null } : {}) }));
      if (ll) void get().runLeak();
    },
    setLeakSetup: (patch) => {
      const st = get();
      const leakSetup = tidy({ ...st.leakSetup, ...patch });
      if (JSON.stringify(leakSetup) === JSON.stringify(st.leakSetup)) return;
      set({ leakSetup, leakSaved: null });
      if (st.leakPoint) soon();
    },
    setLeakLead: (model) =>
      // La carte lit le référentiel retenu en retraçant le panache : lui redonner ses référentiels la fait retracer.
      set((s) => ({ leakLead: model, leakSaved: null, plumeModels: { ...s.plumeModels } })),
    playLeakScenario: (s) => {
      const st = get();
      if (!s) {
        // Quitter la fiche garde ses réglages et son point : on part d'eux pour jouer librement.
        if (st.leakFor !== null) set({ leakFor: null });
        return;
      }
      // Ce que la fiche ne dit pas prend les valeurs de départ du simulateur, pas celles du dernier essai : une fiche se calcule toujours pareil.
      const setup = setupOf(s.params, LEAK_DEFAULTS);
      const point: [number, number] = [s.place.ll[0], s.place.ll[1]];
      const same = JSON.stringify([setup, point]) === JSON.stringify([st.leakSetup, st.leakPoint]);
      if (s.id === st.leakFor && same) return;
      set({ leakFor: s.id, simPicking: null, ...(same ? {} : { leakSetup: setup, leakPoint: point, leakSaved: null, leakLead: null }) });
      if (!same || !st.leakRun) void get().runLeak();
    },
    leakFromSubstance: (id, name) => {
      // Le référentiel retenu revient à son défaut : l'ERG quand il parle de cette substance, sinon l'ATP-45.
      set((st) => ({ leakFor: null, leakLead: null, plumeModels: { ...st.plumeModels } }));
      get().setLeakSetup({ substanceId: id, substanceName: name });
      if (!get().leakPoint) set({ simPicking: "leak" });
    },
    attachLeakScenario: (id) => set({ leakFor: id }),
    markLeakSaved: (run, model) => set({ leakSaved: { run, model } }),
    runLeak: async () => {
      const { leakPoint: point, leakSetup: setup, leakShown } = get();
      if (!point || !leakShown) return;
      const rank = ++asked;
      if (!mayRead(await loadMyPermissions(), "nrbc:view")) return;
      set({ leakBusy: true });
      let view = null;
      try {
        view = (await api.getNrbcPlumeFor(queryOf(point, setup))).data ?? null;
      } catch {
        view = null;
      }
      // Une question plus récente est partie entre-temps : sa réponse dira l'état de l'écran.
      if (rank !== asked) return;
      if (!view) return set({ leakBusy: false, leakFailed: true });
      const leakRun: LeakRun = { point, setup, view };
      set({ leakRun, leakBusy: false, leakFailed: false, ...(onMap() ? { plumeData: view } : {}) });
    },
    clearLeak: () => {
      asked++;
      if (settle) clearTimeout(settle);
      settle = null;
      set({ leakPoint: null, leakRun: null, leakBusy: false, leakFailed: false, leakSaved: null, leakFor: null, leakLead: null, simPicking: get().simPicking === "leak" ? null : get().simPicking, ...(onMap() ? { plumeData: null } : {}) });
    },
  };
};
