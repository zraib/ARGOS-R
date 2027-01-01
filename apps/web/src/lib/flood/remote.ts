// ============================================================================
// IRIS — une crue calculée dans un fil à part, vue depuis l'écran (ADR 0103)
//
// `scoutFlood` demande jusqu'où l'eau va ; `startFlood` lance le calcul et
// rend tout de suite ce que l'écran en lit (`FloodMirror`), qui se remplit à
// mesure. Dans un navigateur, le calcul part dans son fil (`flood.worker.ts`) :
// la carte et le panneau restent fluides, et le calcul ne ralentit pas quand
// l'affichage peine. Là où il n'y a pas de fil (ou s'il ne démarre pas), le
// calcul tourne sur place, par tranches, et parle le même langage.
// ============================================================================

import type { DemGrid } from "@/lib/flood/grid";
import type { FloodFrame } from "@/lib/flood/frames";
import { FloodRun, driveFloodRun, type FloodImpact, type FloodRunInit, type FloodSetup, type FloodSummary, type FloodView } from "@/lib/flood/run";
import { FloodTeller, scoutedOf, type FloodMessage, type FloodOrder, type FloodScouted, type FloodUpdate } from "@/lib/flood/wire";

/** Ce que l'écran tient d'un calcul qui tourne ailleurs. */
export class FloodMirror implements FloodView {
  readonly grid: DemGrid;
  readonly cellMeters: number;
  readonly setup: FloodSetup;
  readonly origin: [number, number];
  readonly nFrames: number;
  readonly horizonS: number;
  readonly frameEveryS: number;
  readonly frames: FloodFrame[] = [];
  readonly impacts: FloodImpact[] = [];
  summary: FloodSummary | null = null;
  done = false;
  aborted = false;
  /** Posé par `startFlood` : ce qui arrête le calcul, où qu'il tourne. */
  stop: () => void = () => undefined;

  constructor(init: FloodRunInit) {
    this.grid = init.grid;
    this.cellMeters = init.cellMeters;
    this.setup = init.setup;
    this.origin = init.origin;
    this.horizonS = init.setup.horizonH * 3600;
    this.frameEveryS = init.frameEveryS;
    this.nFrames = Math.floor(this.horizonS / init.frameEveryS + 1e-6) + 1;
    // L'instant zéro : rien n'est encore inondé.
    this.frames.push({ t: 0, x0: 0, y0: 0, w: 0, h: 0, data: new Uint8Array(0), area: 0, everKm2: 0, unsafeKm2: 0, maxDepth: 0, volume: 0, volumeIn: 0, volumeSea: 0, volumeEdge: 0 });
  }

  get head(): number {
    return this.frames.length - 1;
  }

  receive(u: FloodUpdate): void {
    for (const f of u.frames) this.frames.push(f);
    this.impacts.length = 0;
    for (const i of u.impacts) this.impacts.push(i);
    if (u.summary) this.summary = u.summary;
    this.done = u.done;
  }

  abort(): void {
    if (this.done || this.aborted) return;
    this.aborted = true;
    this.stop();
  }
}

function worker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("./flood.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}

/** Le repérage sur place, par tranches. */
async function scoutHere(init: FloodRunInit): Promise<FloodScouted> {
  const run = new FloodRun(init);
  await driveFloodRun(run, () => undefined);
  return scoutedOf(run);
}

/** Jusqu'où l'eau va sur ce relief, et ce que le calcul a coûté. `signal` l'arrête. */
export function scoutFlood(init: FloodRunInit, signal?: AbortSignal): Promise<FloodScouted> {
  const w = worker();
  if (!w) return scoutHere(init);
  return new Promise((resolve, reject) => {
    const stop = () => {
      w.terminate();
      reject(new Error("arrêté"));
    };
    signal?.addEventListener("abort", stop, { once: true });
    w.onerror = () => {
      // Le fil n'a pas démarré : le repérage se fait sur place.
      w.terminate();
      signal?.removeEventListener("abort", stop);
      scoutHere(init).then(resolve, reject);
    };
    w.onmessage = (e: MessageEvent<FloodMessage>) => {
      if (e.data.type !== "scouted") return;
      w.terminate();
      signal?.removeEventListener("abort", stop);
      resolve(e.data);
    };
    w.postMessage({ kind: "scout", init } satisfies FloodOrder);
  });
}

/** Le calcul sur place : il démarre au tour suivant, le temps que l'appelant garde la vue. */
function startHere(init: FloodRunInit, mirror: FloodMirror, onChange: (view: FloodView) => void): void {
  const run = new FloodRun(init);
  const teller = new FloodTeller(run);
  mirror.stop = () => run.abort();
  setTimeout(
    () =>
      void driveFloodRun(run, () => {
        if (!run.aborted) mirror.receive(teller.next());
        onChange(mirror);
      }),
    0,
  );
}

/**
 * Lance le calcul et rend sa vue. `onChange` est appelé à chaque lot d'images,
 * et une dernière fois à la fin (`done`, le bilan est posé) ou si le calcul
 * s'est arrêté (`aborted`).
 */
export function startFlood(init: FloodRunInit, onChange: (view: FloodView) => void): FloodView {
  const mirror = new FloodMirror(init);
  const w = worker();
  if (!w) {
    startHere(init, mirror, onChange);
    return mirror;
  }
  let heard = false;
  mirror.stop = () => w.terminate();
  w.onerror = () => {
    w.terminate();
    if (!heard) {
      // Le fil n'a pas démarré : le calcul se fait sur place.
      startHere(init, mirror, onChange);
      return;
    }
    if (mirror.done || mirror.aborted) return;
    mirror.aborted = true;
    onChange(mirror);
  };
  w.onmessage = (e: MessageEvent<FloodMessage>) => {
    if (e.data.type !== "update" || mirror.aborted) return;
    heard = true;
    mirror.receive(e.data);
    if (e.data.done) w.terminate();
    onChange(mirror);
  };
  w.postMessage({ kind: "run", init } satisfies FloodOrder);
  return mirror;
}
