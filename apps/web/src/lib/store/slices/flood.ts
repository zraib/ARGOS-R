// ============================================================================
// lib/store/slices/flood.ts — crue : un point de départ, une eau, et l'inondation
// qui gagne le relief (ADR 0103)
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
//
// Le calcul se fait sur le poste, dans un fil à part, en deux temps : un
// repérage à maille large dit jusqu'où l'eau va, puis le calcul se joue à la
// maille la plus fine dont le relief contient cette étendue (`lib/flood/plan`).
// Seules les tuiles d'altitude de la carte sont demandées au réseau. Ouvert
// depuis une fiche du registre, le simulateur joue son hypothèse et le résultat
// s'enregistre dessus.
//
// Les stations suivies (débits prévus, servis par l'API, jamais appelés depuis
// le navigateur) se lisent dans l'Anticipation ; ici, une station ne sert qu'à
// poser le point de départ et à proposer ses débits.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import type { FloodFeedStatus, FloodForecast, FloodGauge, FloodInundationMap, FloodPolygon } from "@/lib/types";
import { api, loadMyPermissions } from "@/lib/api";
import { unitsInPlace } from "@/lib/engagements";
import { mayRead } from "@/lib/permissions";
import { loadDemRect } from "@/lib/flood/dem";
import { cellSizeMeters, gridPixel, lngLatToTileFrac } from "@/lib/flood/grid";
import { isSea } from "@/lib/flood/hydro";
import { SCOUT_Z, finalRect, scoutRect } from "@/lib/flood/plan";
import { scoutFlood, startFlood } from "@/lib/flood/remote";
import { FLOOD_DEFAULTS, hypothesisKey, setupOf, tidy } from "@/lib/flood/result";
import type { FloodPoi, FloodSetup, FloodView } from "@/lib/flood/run";
import type { Scenario } from "@/lib/scenarios";
import { shelterPosition } from "@/lib/ai/opsnetAffecteur";

/** Ce qui empêche le calcul : pas de point, pas de relief, un point sans altitude ou en mer, un calcul interrompu. */
export type FloodSimError = "seed" | "dem" | "elevation" | "sea" | "failed";
/** Ce que le calcul fait avant sa première image : il repère l'étendue, puis charge le relief à la maille retenue. */
export type FloodPhase = "scout" | "relief";

/** Images gardées sur la durée jouée : assez pour un curseur fin, peu pour la mémoire. */
const FLOOD_FRAMES = 120;

export interface FloodSlice {
  // --- stations suivies ---
  floodStatus: FloodFeedStatus | null;
  floodGauges: FloodGauge[];
  /** Les stations se montrent sur la carte : en choisir une y pose le point de départ. */
  floodGaugesOn: boolean;
  floodBusy: boolean;
  /** La station dont part l'hypothèse ; `null` dès que le point est posé ailleurs. */
  floodSel: string | null;
  floodForecast: FloodForecast | null;
  /** Les cartes d'inondation publiées pour la station choisie (Flood Hub), avec leur niveau. */
  floodPolygons: { level: FloodInundationMap["level"]; polygon: FloodPolygon }[];
  floodMapsOn: boolean;
  // --- simulateur ---
  floodSeed: [number, number] | null;
  /** Le prochain clic sur la carte pose le point de départ. */
  floodArming: boolean;
  floodSetup: FloodSetup;
  /** Le calcul en cours ou fini ; mutable, partagé par référence : `floodFrames` et `floodDone` signalent ses changements. */
  floodSim: FloodView | null;
  floodFrames: number;
  floodDone: boolean;
  /** Des tuiles d'altitude manquent : l'eau ne passe pas là où le relief est inconnu. */
  floodPartial: boolean;
  /** Relief en chargement ou calcul en cours. */
  floodSimBusy: boolean;
  floodPhase: FloodPhase | null;
  floodSimError: FloodSimError | null;
  /** Avancement de la lecture, 0 (l'instant du départ) à 1 (la fin de la durée jouée). */
  floodProgress: number;
  floodPlaying: boolean;
  /**
   * Le scénario du registre dont on joue l'hypothèse : ses réglages et son lieu
   * sont alors ceux de la fiche, et le résultat s'enregistre dessus. `null` :
   * calcul libre.
   */
  floodFor: string | null;
  /** Le calcul dont le résultat est déjà sur la fiche : l'écran ne propose pas de l'enregistrer deux fois. */
  floodSaved: FloodView | null;
  /** La carte est priée de venir sur le point de départ (celui d'une fiche ou d'une station) ; elle éteint la demande en la servant. */
  floodLook: boolean;
  loadFloodGauges: () => Promise<void>;
  toggleFloodGauges: () => void;
  /** Choisit une station : elle devient le point de départ d'une crue de rivière, et ses débits se proposent. */
  selectFloodGauge: (id: string | null) => Promise<void>;
  toggleFloodMaps: () => void;
  markFloodSaved: (run: FloodView) => void;
  /** Charge l'hypothèse d'un scénario (ou la quitte, avec `null`) ; un calcul fait sous une autre hypothèse s'efface. */
  playFloodScenario: (s: Pick<Scenario, "id" | "params" | "place"> | null) => void;
  /** Attache le calcul en cours à la fiche qu'on vient d'en tirer, sans rien effacer. */
  attachFloodScenario: (id: string) => void;
  setFloodArming: (v: boolean) => void;
  setFloodSeed: (ll: [number, number] | null) => void;
  setFloodSetup: (patch: Partial<FloodSetup>) => void;
  runFloodSim: () => Promise<void>;
  clearFloodSim: () => void;
  setFloodProgress: (p: number) => void;
  setFloodPlaying: (v: boolean) => void;
}

/** Les éléments qui portent une position — un élément sans point n'est ni dedans ni dehors. */
function avecPosition<T extends { ll?: [number, number] }>(items: readonly T[]): (T & { ll: [number, number] })[] {
  return items.filter((x): x is T & { ll: [number, number] } => Array.isArray(x.ll) && x.ll.length === 2);
}

/** Le dernier calcul demandé : un calcul effacé ou remplacé pendant le repérage ne doit pas s'installer. */
let ticket = 0;
/** Ce qui arrête le repérage en cours. */
let scouting: AbortController | null = null;

export const createFloodSlice: StateCreator<ArgosState, [], [], FloodSlice> = (set, get) => ({
  floodStatus: null,
  floodGauges: [],
  floodGaugesOn: false,
  floodBusy: false,
  floodSel: null,
  floodForecast: null,
  floodPolygons: [],
  floodMapsOn: true,
  floodSeed: null,
  floodArming: false,
  floodSetup: FLOOD_DEFAULTS,
  floodSim: null,
  floodFrames: 0,
  floodDone: false,
  floodPartial: false,
  floodSimBusy: false,
  floodPhase: null,
  floodSimError: null,
  floodProgress: 0,
  floodPlaying: false,
  floodFor: null,
  floodSaved: null,
  floodLook: false,

  // Les prévisions de crue sont servies sous la même permission que la météo.
  loadFloodGauges: async () => {
    if (get().floodBusy) return;
    if (!mayRead(await loadMyPermissions(), "seismic:view")) return;
    set({ floodBusy: true });
    try {
      const [status, gauges] = await Promise.all([api.getFloodStatus(), api.getFloodGauges()]);
      set({
        floodStatus: status.data ?? get().floodStatus,
        floodGauges: Array.isArray(gauges.data) ? gauges.data : get().floodGauges,
      });
    } catch {
      /* flux indisponible : l'état précédent reste, le statut le dit */
    } finally {
      set({ floodBusy: false });
    }
  },
  toggleFloodGauges: () => {
    const on = !get().floodGaugesOn;
    set({ floodGaugesOn: on });
    if (on && get().floodGauges.length === 0) void get().loadFloodGauges();
  },
  selectFloodGauge: async (id) => {
    if (!id) {
      set({ floodSel: null, floodForecast: null, floodPolygons: [] });
      return;
    }
    // L'hypothèse d'une fiche ne se change pas d'un clic sur la carte.
    if (get().floodFor !== null) return;
    if (!get().floodGauges.some((g) => g.gaugeId === id)) await get().loadFloodGauges();
    const jauge = get().floodGauges.find((g) => g.gaugeId === id);
    if (!jauge || get().floodFor !== null) return;
    set((s) => ({
      floodSel: id,
      floodForecast: null,
      floodPolygons: [],
      floodGaugesOn: true,
      floodSeed: [jauge.ll[0], jauge.ll[1]],
      floodLook: true,
      floodArming: false,
      floodSimError: null,
      // Une station mesure un cours d'eau : l'hypothèse devient une crue de rivière.
      floodSetup: { ...s.floodSetup, source: "river" },
    }));
    // La prévision et les cartes d'inondation arrivent chacune de leur côté :
    // une carte absente ne prive pas de la prévision, et inversement.
    const [prevision, cartes] = await Promise.all([
      api.getFloodForecast(id).then((r) => r.data ?? null).catch(() => null),
      Promise.all(
        jauge.inundationMaps.map((m) =>
          api
            .getFloodPolygon(m.polygonId)
            .then((r) => (r.data ? { level: m.level, polygon: r.data } : null))
            .catch(() => null),
        ),
      ),
    ]);
    // Une autre station a pu être choisie entre-temps, ou le point posé ailleurs : on ne pose que ce qui vaut encore.
    if (get().floodSel !== id) return;
    set({
      floodForecast: prevision,
      floodPolygons: cartes.filter((c): c is { level: FloodInundationMap["level"]; polygon: FloodPolygon } => c !== null),
    });
  },
  toggleFloodMaps: () => set((s) => ({ floodMapsOn: !s.floodMapsOn })),

  markFloodSaved: (run) => set({ floodSaved: run }),
  playFloodScenario: (s) => {
    const st = get();
    if (!s) {
      // Quitter la fiche garde ses réglages et son point : on part d'eux pour jouer librement.
      if (st.floodFor !== null) set({ floodFor: null });
      return;
    }
    // Ce que la fiche ne dit pas prend les valeurs de départ du simulateur, pas celles du dernier essai : une fiche se calcule toujours pareil.
    const setup = setupOf(s.params, FLOOD_DEFAULTS);
    const seed: [number, number] = [s.place.ll[0], s.place.ll[1]];
    const same = hypothesisKey(setup) === hypothesisKey(st.floodSetup) && st.floodSeed !== null && st.floodSeed[0] === seed[0] && st.floodSeed[1] === seed[1];
    if (s.id === st.floodFor && same) return;
    // Un calcul fait sous une autre hypothèse n'est pas celui de cette fiche.
    if (!same) st.clearFloodSim();
    set({ floodFor: s.id, floodSetup: setup, floodSeed: seed, floodLook: true, floodArming: false, floodSimError: null, floodSel: null, floodForecast: null, floodPolygons: [] });
  },
  attachFloodScenario: (id) => set({ floodFor: id }),
  setFloodArming: (v) => set({ floodArming: v }),
  // Un point posé à la main n'est plus celui d'une station.
  setFloodSeed: (ll) => set({ floodSeed: ll, floodArming: false, floodSimError: null, floodSel: null, floodForecast: null, floodPolygons: [] }),
  setFloodSetup: (patch) => set((s) => ({ floodSetup: tidy({ ...s.floodSetup, ...patch }), floodSimError: null })),
  clearFloodSim: () => {
    ticket++;
    scouting?.abort();
    scouting = null;
    get().floodSim?.abort();
    set({ floodSim: null, floodSaved: null, floodFrames: 0, floodDone: false, floodPartial: false, floodSimBusy: false, floodPhase: null, floodSimError: null, floodPlaying: false, floodProgress: 0 });
  },
  setFloodProgress: (p) => set({ floodProgress: Math.min(1, Math.max(0, p)) }),
  // Relancer depuis la fin repart du début ; sinon la lecture reprend où elle en était.
  setFloodPlaying: (v) => set((s) => ({ floodPlaying: v && s.floodSim !== null, floodProgress: v && s.floodProgress >= 1 ? 0 : s.floodProgress })),

  /**
   * Repère jusqu'où l'eau va, charge le relief à la maille retenue, puis lance
   * le calcul et sa lecture : les images arrivent au fil de l'eau. Il relève au
   * passage quand l'eau atteint hôpitaux, unités, abris et villes. Tout se
   * passe ici : aucune donnée ne part vers un service.
   */
  runFloodSim: async () => {
    const s0 = get();
    const seed = s0.floodSeed;
    if (!seed) {
      set({ floodSimError: "seed" });
      return;
    }
    if (s0.floodSimBusy) return;
    const setup = s0.floodSetup;
    s0.floodSim?.abort();
    set({ floodSimBusy: true, floodPhase: "scout", floodSimError: null, floodSim: null, floodSaved: null, floodFrames: 0, floodDone: false, floodPartial: false, floodPlaying: false, floodProgress: 0, floodArming: false });
    const mine = ++ticket;
    const refuse = (error: FloodSimError) => {
      if (mine === ticket) set({ floodSimError: error, floodSimBusy: false, floodPhase: null });
    };
    try {
      // --- 1. le repérage : un relief très large, à maille large ---
      const wideRect = scoutRect(lngLatToTileFrac(seed[0], seed[1], SCOUT_Z));
      const wide = await loadDemRect(wideRect);
      if (mine !== ticket) return;
      if (!wide) return refuse("dem");
      const p0 = gridPixel(wide, seed[0], seed[1]);
      const e0 = p0 ? wide.elev[p0.py * wide.width + p0.px] : NaN;
      if (!p0 || !Number.isFinite(e0)) return refuse("elevation");
      // À cette maille, un point du rivage peut tomber en mer : le repérage n'a alors rien à dire, et le calcul se joue au plus fin autour du point.
      let scouted: { box: { x0: number; y0: number; x1: number; y1: number } | null; cellSteps: number; truncated: boolean } = { box: null, cellSteps: 0, truncated: false };
      const wideCell = cellSizeMeters(SCOUT_Z, seed[1]);
      if (!isSea(wide, wideCell, p0.px, p0.py)) {
        const stop = new AbortController();
        scouting = stop;
        scouted = await scoutFlood({ grid: wide, cellMeters: wideCell, origin: seed, seedPx: p0.px, seedPy: p0.py, setup, frameEveryS: setup.horizonH * 3600, pois: [] }, stop.signal);
        if (mine !== ticket) return;
      }
      const rect = finalRect({ rect: wideRect, box: scouted.box, seed: p0, cellSteps: scouted.cellSteps, truncated: scouted.truncated });

      // --- 2. le relief du calcul, à la maille retenue ---
      set({ floodPhase: "relief" });
      const grid = rect === wideRect ? wide : await loadDemRect(rect);
      if (mine !== ticket) return;
      if (!grid) return refuse("dem");
      const p = gridPixel(grid, seed[0], seed[1]);
      const seedElev = p ? grid.elev[p.py * grid.width + p.px] : NaN;
      if (!p || !Number.isFinite(seedElev)) return refuse("elevation");
      const cellMeters = cellSizeMeters(rect.z, seed[1]);
      if (isSea(grid, cellMeters, p.px, p.py)) return refuse("sea");
      let inconnues = false;
      for (let i = 0; i < grid.elev.length; i += 97) {
        if (!Number.isFinite(grid.elev[i])) {
          inconnues = true;
          break;
        }
      }
      const st = get();
      const pois: FloodPoi[] = [
        ...avecPosition(st.hospitals).map((h): FloodPoi => ({ id: `h:${h.nom}`, kind: "hospital", nom: h.nom, ll: h.ll })),
        ...unitsInPlace(avecPosition(st.units), st.incidents, st.engagements).map((u): FloodPoi => ({ id: `u:${u.nom}`, kind: "unit", nom: u.nom, ll: u.ll })),
        ...st.shelters
          .map((a) => ({ nom: a.nom, ll: shelterPosition(a, st.cities) }))
          .filter((a): a is { nom: string; ll: [number, number] } => a.ll !== null)
          .map((a): FloodPoi => ({ id: `a:${a.nom}`, kind: "shelter", nom: a.nom, ll: a.ll })),
        ...st.cities.map((c): FloodPoi => ({ id: `c:${c.v}`, kind: "city", nom: c.v, ll: c.ll })),
      ];

      // --- 3. le calcul, dans son fil ; ses images arrivent au fil de l'eau et la lecture les suit ---
      const horizonS = setup.horizonH * 3600;
      const view = startFlood({ grid, cellMeters, origin: seed, seedPx: p.px, seedPy: p.py, setup, frameEveryS: horizonS / FLOOD_FRAMES, pois }, (v) => {
        // Un calcul remplacé ou effacé entre-temps ne touche plus au magasin.
        if (get().floodSim !== v) return;
        if (v.aborted) {
          set({ floodSimBusy: false, floodSimError: "failed", floodPlaying: false });
          return;
        }
        const starts = v.frames.length > 1 && get().floodFrames <= 1;
        set({ floodFrames: v.frames.length, floodDone: v.done, floodSimBusy: !v.done, ...(starts ? { floodPlaying: true } : {}) });
      });
      set({ floodSim: view, floodFrames: 1, floodDone: false, floodPartial: inconnues, floodPhase: null, floodProgress: 0 });
    } catch {
      return refuse("dem");
    }
  },
});
