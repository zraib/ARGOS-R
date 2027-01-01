// ============================================================================
// IRIS — une simulation d'inondation qui court : images au fil de l'eau, bilan à la fin
//
// `driveFloodRun` avance la simulation par tranches et rend la main entre
// deux, dépose un instantané à chaque échéance et note quand l'eau atteint
// chaque point d'intérêt (hôpital, unité, abri, ville). À la fin, le bilan :
// la surface que l'eau a touchée, classe de danger par classe, la plus haute
// lame, le contour de la zone inondée, et pour chaque lieu atteint l'heure
// d'arrivée et la hauteur qu'il a connue. Tout reste sur le poste ; le calcul
// tourne dans un fil à part quand le navigateur en donne un (`remote.ts`).
// ============================================================================

import { gridPixel, type DemGrid } from "@/lib/flood/grid";
import { HAZARD_CLASSES, UNSAFE_FROM, type HazardClass } from "@/lib/flood/hazard";
import { FloodSimulation, scenarioOf, type FloodScenarioParams, type HydroParams } from "@/lib/flood/hydro";
import { snapshotFrame, type FloodFrame } from "@/lib/flood/frames";
import { outline, ringLngLat, simplifyRing } from "@/lib/sim/contour";
import { now, poiCells, souffle, type PixelBox, type SpreadImpact, type SpreadPoi, type SpreadPoiKind, type SpreadRun } from "@/lib/sim/spread";

export type FloodPoi = SpreadPoi;
/** Un point d'intérêt que l'eau a atteint : quand (s simulées) et sous quelle lame (m, `value`) alors. */
export type FloodImpact = SpreadImpact;
/** L'hypothèse d'une crue : ce que le simulateur joue, et ce que la fiche du scénario porte. */
export type FloodSetup = FloodScenarioParams;

/** Points gardés du contour de la zone inondée : ce que le registre accepte, avec de la marge. */
const RING_POINTS = 160;
/** Part de l'eau sortie par les bords du relief au-delà de laquelle le résultat est dit tronqué. */
export const TRUNCATED_SHARE = 0.02;

/** Un lieu que l'eau a atteint, au bilan : quand, et ce qu'il a connu de pire. */
export interface FloodReached {
  id: string;
  kind: SpreadPoiKind;
  name: string;
  /** Minutes après le début. */
  minutes: number;
  /** Plus haute lame au lieu (m), et plus forte classe de danger. */
  depth: number;
  cls: HazardClass;
}

/** Le bilan d'une crue jouée jusqu'au bout. */
export interface FloodSummary {
  /** Surface inondée à un moment ou à un autre (km²), par classe de danger (1 à 6), et sa part dangereuse à pied. */
  floodedKm2: number;
  byClass: number[];
  unsafeKm2: number;
  /** Plus haute lame portée par une cellule (m). */
  maxDepth: number;
  /** Débit de pointe de l'hypothèse (m³/s) ; volumes entré, resté au sol, parti en mer, sorti par les bords du relief (m³). */
  peakQ: number;
  volumeIn: number;
  volumeGround: number;
  volumeSea: number;
  volumeEdge: number;
  /** Trop d'eau est sortie par les bords : la zone inondée est incomplète. */
  truncated: boolean;
  reached: FloodReached[];
  /** Le contour de la zone inondée autour du point de départ, en [lng, lat], fermé ; `null` si rien n'est inondé. */
  ring: [number, number][] | null;
  /** La boîte des cellules inondées (bornes hautes exclusives). */
  box: PixelBox | null;
}

export interface FloodRunInit {
  grid: DemGrid;
  cellMeters: number;
  /** Le point de départ, en [lng, lat] et en cellule. */
  origin: [number, number];
  seedPx: number;
  seedPy: number;
  setup: FloodSetup;
  /** Espacement des instantanés (s). */
  frameEveryS: number;
  pois: readonly SpreadPoi[];
  params?: HydroParams;
}

/** Ce que l'écran lit d'une crue, qu'elle se calcule ici ou dans un fil à part. */
export interface FloodView extends SpreadRun<FloodFrame> {
  readonly cellMeters: number;
  /** L'hypothèse et le point que ce calcul a joués : un résultat ne vaut que pour eux. */
  readonly setup: FloodSetup;
  readonly origin: [number, number];
  /** Le bilan, une fois le calcul fini. */
  summary: FloodSummary | null;
}

/** Une simulation en cours ou finie : ses images, ses impacts, son état. Mutable, partagée par référence. */
export class FloodRun implements FloodView {
  readonly grid: DemGrid;
  readonly cellMeters: number;
  readonly setup: FloodSetup;
  readonly origin: [number, number];
  readonly sim: FloodSimulation;
  readonly frames: FloodFrame[] = [];
  readonly impacts: FloodImpact[] = [];
  /** Nombre d'images une fois le calcul fini (instant 0 compris). */
  readonly nFrames: number;
  readonly horizonS: number;
  readonly frameEveryS: number;
  readonly controller = new AbortController();
  summary: FloodSummary | null = null;
  done = false;
  aborted = false;
  private readonly peakQ: number;
  private readonly seed: { px: number; py: number };
  private readonly pois: { poi: SpreadPoi; i: number }[];
  private readonly reached = new Set<string>();

  constructor(init: FloodRunInit) {
    const scenario = scenarioOf(init.setup);
    this.grid = init.grid;
    this.cellMeters = init.cellMeters;
    this.setup = init.setup;
    this.origin = init.origin;
    this.peakQ = scenario.peakQ;
    this.seed = { px: init.seedPx, py: init.seedPy };
    this.sim = new FloodSimulation(init.grid, init.cellMeters, init.seedPx, init.seedPy, scenario.hydrograph, init.params);
    this.horizonS = init.setup.horizonH * 3600;
    this.frameEveryS = init.frameEveryS;
    this.nFrames = Math.floor(this.horizonS / init.frameEveryS + 1e-6) + 1;
    this.pois = poiCells(init.grid, init.pois, gridPixel);
    this.frames.push(snapshotFrame(this.sim, 0));
  }

  /** Indice de la dernière image calculée. */
  get head(): number {
    return this.frames.length - 1;
  }

  /** Dépose l'instantané de l'instant `t` et relève les points que l'eau vient d'atteindre. */
  capture(t: number): void {
    this.frames.push(snapshotFrame(this.sim, t));
    for (const { poi, i } of this.pois) {
      if (this.reached.has(poi.id) || this.sim.hazard[i] === 0) continue;
      this.reached.add(poi.id);
      this.impacts.push({ ...poi, reachedAt: this.sim.arrival[i], value: this.sim.h[i] });
    }
  }

  /** Le bilan du calcul tel qu'il est : ce que l'eau a touché, menacé, atteint. */
  summarise(): FloodSummary {
    const { sim, grid } = this;
    const box = sim.ever ? { ...sim.ever } : null;
    const byClass = HAZARD_CLASSES.map(() => 0);
    let maxDepth = 0;
    if (box) {
      for (let y = box.y0; y < box.y1; y++) {
        for (let x = box.x0; x < box.x1; x++) {
          const i = y * sim.width + x;
          const cls = sim.hazard[i];
          if (cls === 0) continue;
          byClass[cls - 1]++;
          if (sim.peak[i] > maxDepth) maxDepth = sim.peak[i];
        }
      }
    }
    const km2 = (sim.dx * sim.dx) / 1e6;
    for (let k = 0; k < byClass.length; k++) byClass[k] *= km2;
    const reached = this.pois
      .filter(({ i }) => sim.hazard[i] > 0)
      .map(({ poi, i }): FloodReached => ({ id: poi.id, kind: poi.kind, name: poi.nom, minutes: sim.arrival[i] / 60, depth: sim.peak[i], cls: sim.hazard[i] as HazardClass }))
      .sort((a, b) => a.minutes - b.minutes);
    // Le contour part du point de départ ; si l'eau n'y est jamais montée à dix centimètres, de la cellule inondée la plus proche.
    let ring: [number, number][] | null = null;
    if (box) {
      const inside = (x: number, y: number) => x >= box.x0 && y >= box.y0 && x < box.x1 && y < box.y1 && sim.hazard[y * sim.width + x] > 0;
      let from: { x: number; y: number } | null = inside(this.seed.px, this.seed.py) ? { x: this.seed.px, y: this.seed.py } : null;
      if (!from) {
        let best = Infinity;
        for (let y = box.y0; y < box.y1; y++) {
          for (let x = box.x0; x < box.x1; x++) {
            if (sim.hazard[y * sim.width + x] === 0) continue;
            const d = (x - this.seed.px) ** 2 + (y - this.seed.py) ** 2;
            if (d < best) {
              best = d;
              from = { x, y };
            }
          }
        }
      }
      const raw = from && outline(inside, box, from.x, from.y);
      if (raw) ring = ringLngLat(grid, simplifyRing(raw, RING_POINTS)) as [number, number][];
    }
    return {
      floodedKm2: byClass.reduce((a, b) => a + b, 0),
      byClass,
      unsafeKm2: byClass.slice(UNSAFE_FROM - 1).reduce((a, b) => a + b, 0),
      maxDepth,
      peakQ: this.peakQ,
      volumeIn: sim.volumeIn,
      volumeGround: sim.volumeOnGround(),
      volumeSea: sim.volumeSea,
      volumeEdge: sim.volumeEdge,
      truncated: sim.volumeIn > 0 && sim.volumeEdge / sim.volumeIn > TRUNCATED_SHARE,
      reached,
      ring,
      box,
    };
  }

  abort(): void {
    this.controller.abort();
  }
}

/**
 * Fait courir la simulation jusqu'à son horizon par tranches de `budgetMs`,
 * en rendant la main entre deux. `onFrame` est appelé quand de nouvelles
 * images sont là, et une dernière fois à la fin — le bilan est alors posé — ou
 * à l'arrêt demandé.
 */
export async function driveFloodRun(run: FloodRun, onFrame: (run: FloodRun) => void, budgetMs = 12): Promise<void> {
  const { sim, controller } = run;
  let next = run.frameEveryS;
  while (sim.t < run.horizonS && !controller.signal.aborted) {
    const t0 = now();
    let fresh = false;
    while (now() - t0 < budgetMs && sim.t < run.horizonS) {
      sim.step();
      while (sim.t >= next - 1e-6 && run.frames.length < run.nFrames) {
        run.capture(next);
        next += run.frameEveryS;
        fresh = true;
      }
    }
    if (fresh) onFrame(run);
    await souffle();
  }
  run.aborted = controller.signal.aborted;
  if (!run.aborted) {
    run.summary = run.summarise();
    run.done = true;
  }
  onFrame(run);
}
