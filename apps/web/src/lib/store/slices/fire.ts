// ============================================================================
// lib/store/slices/fire.ts — feu de forêt : un allumage, un combustible, le
// temps qu'il fait, et le front qui gagne le relief (ADR 0102)
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
//
// Le front est calculé ici même, sur le poste, sur le relief chargé autour du
// point d'allumage ; l'étendue chargée se règle seule sur la course attendue.
// La météo du point vient du courtier de l'API (jamais d'un tiers depuis le
// navigateur) et se corrige à la main. Ouvert depuis une fiche du registre, le
// simulateur joue son hypothèse et le résultat s'enregistre dessus.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api, loadMyPermissions } from "@/lib/api";
import { unitsInPlace } from "@/lib/engagements";
import { mayRead } from "@/lib/permissions";
import { loadDemGrid } from "@/lib/flood/dem";
import { cellSizeMeters, gridPixel } from "@/lib/flood/grid";
import { setupOf, tidy } from "@/lib/fire/result";
import { FIRE_DEFAULTS, behaviourOf, reliefZoom, type FireSetup } from "@/lib/fire/spread";
import { FireRun, driveFireRun } from "@/lib/fire/run";
import type { Scenario } from "@/lib/scenarios";
import type { SpreadPoi } from "@/lib/sim/spread";
import { shelterPosition } from "@/lib/ai/opsnetAffecteur";

/** Ce qui empêche le calcul : pas de point, pas de relief, un point sans altitude ou sur l'eau, un combustible trop humide pour brûler. */
export type FireSimError = "seed" | "dem" | "elevation" | "sea" | "wet";

/** Images gardées sur la durée jouée : assez pour un curseur fin, peu pour la mémoire. */
const FIRE_FRAMES = 120;

export interface FireSlice {
  fireSeed: [number, number] | null;
  /** Le prochain clic sur la carte pose le point d'allumage. */
  fireArming: boolean;
  fireSetup: FireSetup;
  /** Quand la météo du point a été relevée (ISO), ou `null` si les réglages sont à la main. */
  fireWeatherAt: string | null;
  fireWeatherBusy: boolean;
  fireWeatherError: boolean;
  /** Le calcul en cours ou fini ; mutable, partagé par référence : `fireFrames` et `fireDone` signalent ses changements. */
  fireSim: FireRun | null;
  fireFrames: number;
  fireDone: boolean;
  /** Des tuiles d'altitude manquent, ou le front a touché le bord du relief chargé : l'emprise peut être tronquée. */
  firePartial: boolean;
  fireSimBusy: boolean;
  fireSimError: FireSimError | null;
  fireProgress: number;
  firePlaying: boolean;
  /**
   * Le scénario du registre dont on joue l'hypothèse : ses réglages et son lieu
   * sont alors ceux de la fiche, et le résultat s'enregistre dessus. `null` :
   * calcul libre.
   */
  fireFor: string | null;
  /** Le calcul dont le résultat est déjà sur la fiche : l'écran ne propose pas de l'enregistrer deux fois. */
  fireSaved: FireRun | null;
  /** La carte est priée de venir sur le point d'allumage (celui d'une fiche qu'on ouvre) ; elle éteint la demande en la servant. */
  fireLook: boolean;
  markFireSaved: (run: FireRun) => void;
  /** Charge l'hypothèse d'un scénario (ou la quitte, avec `null`) ; un calcul fait sous une autre hypothèse s'efface. */
  playFireScenario: (s: Pick<Scenario, "id" | "params" | "place"> | null) => void;
  /** Attache le calcul en cours à la fiche qu'on vient d'en tirer, sans rien effacer. */
  attachFireScenario: (id: string) => void;
  setFireArming: (v: boolean) => void;
  setFireSeed: (ll: [number, number] | null) => void;
  setFireSetup: (patch: Partial<FireSetup>) => void;
  fetchFireWeather: () => Promise<void>;
  runFireSim: () => Promise<void>;
  clearFireSim: () => void;
  setFireProgress: (p: number) => void;
  setFirePlaying: (v: boolean) => void;
}

function avecPosition<T extends { ll?: [number, number] }>(items: readonly T[]): (T & { ll: [number, number] })[] {
  return items.filter((x): x is T & { ll: [number, number] } => Array.isArray(x.ll) && x.ll.length === 2);
}

/** Le dernier calcul demandé : un calcul effacé ou remplacé pendant que le relief se chargeait ne doit pas s'installer. */
let ticket = 0;

export const createFireSlice: StateCreator<ArgosState, [], [], FireSlice> = (set, get) => ({
  fireSeed: null,
  fireArming: false,
  fireSetup: FIRE_DEFAULTS,
  fireWeatherAt: null,
  fireWeatherBusy: false,
  fireWeatherError: false,
  fireSim: null,
  fireFrames: 0,
  fireDone: false,
  firePartial: false,
  fireSimBusy: false,
  fireSimError: null,
  fireProgress: 0,
  firePlaying: false,
  fireFor: null,
  fireSaved: null,
  fireLook: false,

  markFireSaved: (run) => set({ fireSaved: run }),
  playFireScenario: (s) => {
    const st = get();
    if (!s) {
      // Quitter la fiche garde ses réglages et son point : on part d'eux pour jouer librement.
      if (st.fireFor !== null) set({ fireFor: null });
      return;
    }
    // Ce que la fiche ne dit pas prend les valeurs de départ du simulateur, pas celles du dernier essai : une fiche se calcule toujours pareil.
    const setup = setupOf(s.params, FIRE_DEFAULTS);
    const seed: [number, number] = [s.place.ll[0], s.place.ll[1]];
    const same = JSON.stringify([setup, seed]) === JSON.stringify([st.fireSetup, st.fireSeed]);
    if (s.id === st.fireFor && same) return;
    // Un calcul fait sous une autre hypothèse n'est pas celui de cette fiche.
    if (!same) st.clearFireSim();
    set({ fireFor: s.id, fireSetup: setup, fireSeed: seed, fireLook: true, fireArming: false, fireSimError: null, ...(same ? {} : { fireWeatherAt: null, fireWeatherError: false }) });
  },
  attachFireScenario: (id) => set({ fireFor: id }),
  setFireArming: (v) => set({ fireArming: v }),
  setFireSeed: (ll) => set({ fireSeed: ll, fireArming: false, fireSimError: null, fireWeatherAt: null, fireWeatherError: false }),
  // Un réglage à la main n'est plus « la météo relevée ».
  setFireSetup: (patch) =>
    set((s) => ({
      fireSetup: tidy({ ...s.fireSetup, ...patch }),
      fireSimError: null,
      fireWeatherAt: "windKmh" in patch || "windFromDeg" in patch || "humidityPct" in patch || "tempC" in patch ? null : s.fireWeatherAt,
    })),
  clearFireSim: () => {
    ticket++;
    get().fireSim?.abort();
    set({ fireSim: null, fireSaved: null, fireFrames: 0, fireDone: false, firePartial: false, fireSimBusy: false, fireSimError: null, firePlaying: false, fireProgress: 0 });
  },
  setFireProgress: (p) => set({ fireProgress: Math.min(1, Math.max(0, p)) }),
  setFirePlaying: (v) => set((s) => ({ firePlaying: v && s.fireSim !== null, fireProgress: v && s.fireProgress >= 1 ? 0 : s.fireProgress })),

  /** Le vent, l'humidité et la température du point d'allumage, par le courtier météo de l'API. */
  fetchFireWeather: async () => {
    const seed = get().fireSeed;
    if (!seed || get().fireWeatherBusy) return;
    if (!mayRead(await loadMyPermissions(), "seismic:view")) return;
    set({ fireWeatherBusy: true, fireWeatherError: false });
    try {
      const res = await api.getWeatherForecast(seed[1], seed[0]);
      const cur = res.data?.current;
      if (!cur) {
        set({ fireWeatherError: true });
        return;
      }
      set((s) => ({
        fireSetup: tidy({ ...s.fireSetup, windKmh: cur.wind, windFromDeg: cur.windDir, humidityPct: cur.humidity, tempC: cur.temp }),
        fireSimError: null,
        fireWeatherAt: new Date().toISOString(),
      }));
    } catch {
      set({ fireWeatherError: true });
    } finally {
      set({ fireWeatherBusy: false });
    }
  },

  /**
   * Charge le relief autour du point d'allumage, calcule les heures d'arrivée
   * du front et lance leur lecture ; le calcul court en arrière-plan. Il relève
   * quand le front atteint hôpitaux, unités, abris et villes. Tout se passe
   * ici : aucune donnée ne part vers un service.
   */
  runFireSim: async () => {
    const s0 = get();
    const seed = s0.fireSeed;
    if (!seed) {
      set({ fireSimError: "seed" });
      return;
    }
    if (s0.fireSimBusy) return;
    const setup = s0.fireSetup;
    // Un lit trop humide ne porte pas de front : rien à calculer, et l'écran dit pourquoi.
    if (!behaviourOf(setup).burns) {
      s0.clearFireSim();
      set({ fireSimError: "wet" });
      return;
    }
    s0.fireSim?.abort();
    set({ fireSimBusy: true, fireSimError: null, fireSim: null, fireSaved: null, fireFrames: 0, fireDone: false, firePartial: false, firePlaying: false, fireProgress: 0, fireArming: false });
    const mine = ++ticket;
    const refuse = (error: FireSimError) => {
      if (mine === ticket) set({ fireSimError: error, fireSimBusy: false });
    };
    const z = reliefZoom(setup, seed[1]);
    let run: FireRun;
    try {
      const grid = await loadDemGrid(seed, z, 1);
      if (mine !== ticket) return;
      if (!grid) return refuse("dem");
      const p = gridPixel(grid, seed[0], seed[1]);
      const seedElev = p ? grid.elev[p.py * grid.width + p.px] : NaN;
      if (!p || !Number.isFinite(seedElev)) return refuse("elevation");
      if (seedElev <= 0) return refuse("sea");
      let inconnues = false;
      for (let i = 0; i < grid.elev.length; i += 97) {
        if (!Number.isFinite(grid.elev[i])) {
          inconnues = true;
          break;
        }
      }
      const st = get();
      const pois: SpreadPoi[] = [
        ...avecPosition(st.hospitals).map((h): SpreadPoi => ({ id: `h:${h.nom}`, kind: "hospital", nom: h.nom, ll: h.ll })),
        ...unitsInPlace(avecPosition(st.units), st.incidents, st.engagements).map((u): SpreadPoi => ({ id: `u:${u.nom}`, kind: "unit", nom: u.nom, ll: u.ll })),
        ...st.shelters
          .map((a) => ({ nom: a.nom, ll: shelterPosition(a, st.cities) }))
          .filter((a): a is { nom: string; ll: [number, number] } => a.ll !== null)
          .map((a): SpreadPoi => ({ id: `a:${a.nom}`, kind: "shelter", nom: a.nom, ll: a.ll })),
        ...st.cities.map((c): SpreadPoi => ({ id: `c:${c.v}`, kind: "city", nom: c.v, ll: c.ll })),
      ];
      const horizonS = setup.horizonH * 3600;
      run = new FireRun({ grid, cellMeters: cellSizeMeters(z, seed[1]), origin: seed, seedPx: p.px, seedPy: p.py, setup, horizonS, frameEveryS: horizonS / FIRE_FRAMES, pois });
      set({ fireSim: run, fireFrames: 1, fireDone: false, firePartial: inconnues, fireProgress: 0 });
    } catch {
      return refuse("dem");
    }
    void driveFireRun(run, (r) => {
      if (get().fireSim !== r) return;
      // La lecture part avec les premières images : les heures d'arrivée se calculent d'abord, sans rien à montrer.
      const starts = r.frames.length > 1 && get().fireFrames <= 1;
      set({ fireFrames: r.frames.length, fireDone: r.done, firePartial: get().firePartial || r.truncated, ...(starts ? { firePlaying: true } : {}) });
    }).finally(() => {
      if (get().fireSim === run) set({ fireSimBusy: false });
    });
  },
});
