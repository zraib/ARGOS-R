// ============================================================================
// lib/store/slices/map.ts — carte opérationnelle : couches, 3D/satellite, sélection, météo
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import type {
  Incident,
  MapSelection,
  MarkerKind,
  WeatherGridSeries,
} from "@/lib/types";
import type { RouteResult } from "@/lib/map/routing";
import type { PostPick } from "@/lib/posts";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import {
  LayerState,
  } from "@/lib/store/shared";

/** Outil de mesure : allumé, les points posés, et le chemin qui les relie une fois calculé. */
export interface MeasureState {
  on: boolean;
  pts: [number, number][];
  route: RouteResult | null;
}

export interface MapSlice {
  /** incident à centrer sur la carte (même pattern que quakeFocus) ; consommé puis remis à null */
  incidentFocus: Incident | null;
  /** incrémentée à chaque demande focusIncident, utilisée par MapCanvas pour détecter un focus arrivé avant son mount */
  incidentFocusAt: number;
  /** centrage générique carte : demandé par un composant (Copilot) ; consommé par MapCanvas puis remis à null */
  mapCenterRequest: { ll: [number, number]; zoom: number; at: number; label?: string } | null;
  // --- couches météo de la carte opérationnelle (grille de prévisions 24 h) ---
  wxGrid: WeatherGridSeries | null;
  /** grille mondiale grossière (pas 10°) : couverture planétaire des couches */
  wxWorld: WeatherGridSeries | null;
  /** couches météo actives sur la carte (indépendantes, superposables) */
  wxLayers: { temp: boolean; wind: boolean; precip: boolean };
  // --- sélection de détail ressource / hôpital (partagée avec la carte) ---
  selUnit: string | null;
  selHosp: string | null;
  // --- carte ---
  layers: LayerState;
  map3d: boolean;
  mapSat: boolean;
  /** L'utilisateur a choisi son fond : on ne le change plus à sa place. */
  mapSatChosen: boolean;
  selMarker: MapSelection | null;
  /** Un lieu choisi qui n'est pas un repère : commune cherchée, coordonnées, clic droit. */
  mapPoint: { ll: [number, number]; label?: string } | null;
  /** Outil de mesure. */
  measure: MeasureState;
  // --- mode édition de la carte (lot #12, Super Administrateur) ---
  /** Les postes se posent, se déplacent et se retirent ; hors mode, la carte se lit seulement. */
  mapEdit: boolean;
  /** Instance choisie dans la boîte à outils : le prochain clic sur la carte la pose. */
  armedPost: PostPick | null;
  /** Instance en attente de rattachement (opération, libellé) — la modale de pose. */
  pendingPost: (PostPick & { ll: [number, number] }) | null;
  setMapEdit: (v: boolean) => void;
  armPost: (pick: PostPick | null) => void;
  setPendingPost: (p: (PostPick & { ll: [number, number] }) | null) => void;
  /** Demande le centrage de la carte sur un incident (active la couche incidents) ; null pour purger. */
  focusIncident: (inc: Incident | null) => void;
  /** Demande un centrage générique de la carte (ex: zone géographique). Consommé par MapCanvas. null = purge. */
  setMapCenter: (ll: [number, number] | null, zoom?: number, label?: string) => void;
  /** Bascule une couche météo de la carte (charge la grille à la 1re activation). */
  toggleWxLayer: (k: "temp" | "wind" | "precip") => void;
  /** Charge la grille météo (conditions actuelles) depuis l'API. */
  loadWxGrid: () => Promise<void>;
  toggleLayer: (k: keyof LayerState) => void;
  /** La carte d'accueil d'Opérations ne montre que les opérations ; en la quittant, chacun retrouve ses couches. */
  overviewOnly: (keys: readonly (keyof LayerState)[] | null) => void;
  layersKept: LayerState | null;
  /** Allume ou éteint plusieurs couches d'un geste (les pastilles de la carte). */
  setLayers: (keys: readonly (keyof LayerState)[], on: boolean) => void;
  setMap3d: (v: boolean) => void;
  setMapSat: (v: boolean) => void;
  /** Le fond d'ouverture d'un écran, tant que l'utilisateur n'a pas choisi le sien. */
  openOnBase: (sat: boolean) => void;
  select: (kind: MarkerKind, id: string) => void;
  setMapPoint: (p: { ll: [number, number]; label?: string } | null) => void;
  setMeasure: (next: (m: MeasureState) => MeasureState) => void;
  clearSelection: () => void;
  setSelUnit: (id: string | null) => void;
  setSelHosp: (id: string | null) => void;
}

export const createMapSlice: StateCreator<ArgosState, [], [], MapSlice> = (set, get) => ({
  incidentFocus: null,
  incidentFocusAt: 0,
  mapCenterRequest: null,
  wxGrid: null,
  wxWorld: null,
  wxLayers: { temp: false, wind: false, precip: false },
  selUnit: null,
  selHosp: null,
  // Le réseau civil (106 établissements) est masqué par défaut : il se
  // rallume d'un clic quand l'opérateur cherche une capacité d'accueil.
  layers: { units: true, posts: true, hospitals: true, hospitalsCiv: false, incidents: true, closedOps: false, vehicles: true, field: true, aircraft: true, missions: true, morgues: true, shelters: true, tracings: true, sketches: true, damage: true, trackers: true },
  mapEdit: false,
  armedPost: null,
  pendingPost: null,
  // Quitter le mode désarme le chip et lâche le poste en attente : rien ne
  // reste « à moitié posé » derrière un interrupteur éteint.
  setMapEdit: (v) => set(v ? { mapEdit: true } : { mapEdit: false, armedPost: null, pendingPost: null }),
  armPost: (pick) => set({ armedPost: pick }),
  setPendingPost: (p) => set({ pendingPost: p }),
  map3d: false,
  mapSat: true,
  mapSatChosen: false,
  selMarker: null,
  mapPoint: null,
  measure: { on: false, pts: [], route: null },
  // « Voir sur la carte » : centre sur un incident (pattern identique à focusQuake)
  focusIncident: (inc) => set((s) => {
    if (!inc) return { incidentFocus: null };
    const layers = s.layers.incidents ? s.layers : { ...s.layers, incidents: true };
    return {
      incidentFocus: inc,
      incidentFocusAt: Date.now(),
      selMarker: { kind: "inc", id: inc.id },
      layers,
    };
  }),
  // Centre générique carte (ex: zone géographique, ville) — consommé par MapCanvas useEffect
  // zoom par défaut = 7 (niveau national) sinon explicit.
  setMapCenter: (ll, zoom, label) => set({ mapCenterRequest: ll ? { ll, zoom: zoom ?? 7, at: Date.now(), label } : null }),
  toggleWxLayer: (k) => {
    const s = get();
    const wxLayers = { ...s.wxLayers, [k]: !s.wxLayers[k] };
    set({ wxLayers });
    // Recharge si L'UNE des deux grilles manque (échec précédent inclus).
    if (wxLayers[k] && (!s.wxGrid || !s.wxWorld)) void get().loadWxGrid();
  },
  // Grilles météo (nationale dense + mondiale grossière) : chargées
  // paresseusement à la première activation d'une couche. Les deux appels sont
  // INDÉPENDANTS (allSettled) : l'échec de l'un ne prive pas de l'autre, et la
  // carte re-tente périodiquement tant qu'une grille manque.
  loadWxGrid: async () => {
    if (!mayRead(await loadMyPermissions(), "seismic:view")) return;
    const [res, resW] = await Promise.allSettled([api.getWeatherGrid(), api.getWeatherGridWorld()]);
    if (res.status === "fulfilled") {
      const g = res.value.data;
      if (g && Array.isArray(g.points) && g.points.length > 0) set({ wxGrid: g });
    }
    if (resW.status === "fulfilled") {
      const w = resW.value.data;
      if (w && Array.isArray(w.points) && w.points.length > 0) set({ wxWorld: w });
    }
  },
  layersKept: null,
  overviewOnly: (keys) =>
    set((s) => {
      if (!keys) return s.layersKept ? { layers: s.layersKept, layersKept: null } : {};
      const only = Object.fromEntries(Object.keys(s.layers).map((k) => [k, keys.includes(k as keyof LayerState)])) as unknown as LayerState;
      return { layers: only, layersKept: s.layersKept ?? s.layers };
    }),
  toggleLayer: (k) => set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })),
  setLayers: (keys, on) => set((s) => ({ layers: { ...s.layers, ...Object.fromEntries(keys.map((k) => [k, on])) } })),
  setMap3d: (v) => set({ map3d: v }),
  setMapSat: (v) => set({ mapSat: v, mapSatChosen: true }),
  openOnBase: (sat) => set((s) => (s.mapSatChosen ? {} : { mapSat: sat })),
  select: (kind, id) => set({ selMarker: { kind, id }, mapPoint: null }),
  setMapPoint: (p) => set(p ? { mapPoint: p, selMarker: null } : { mapPoint: null }),
  setMeasure: (next) => set((s) => ({ measure: next(s.measure) })),
  clearSelection: () => set({ selMarker: null, mapPoint: null }),
  setSelUnit: (id) => set({ selUnit: id }),
  setSelHosp: (id) => set({ selHosp: id }),
});
