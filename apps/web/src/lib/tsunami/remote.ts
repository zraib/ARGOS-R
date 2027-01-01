// ============================================================================
// IRIS — un tsunami calculé dans un fil à part, vu depuis l'écran
//
// `startTsunami` lance le calcul et rend ce que l'écran en lit (`TsunamiView`).
// Dans un navigateur, le calcul part dans son fil (`tsunami.worker.ts`) et un
// miroir tient ici ce qu'il envoie : la carte et le panneau restent fluides
// pendant que la vague se calcule. Là où il n'y a pas de fil (ou s'il ne
// démarre pas), le calcul tourne sur place, par tranches.
// ============================================================================

import type { DemGrid } from "@/lib/flood/grid";
import type { SpreadImpact } from "@/lib/sim/spread";
import { loadBathymetry } from "@/lib/tsunami/bathy";
import { TsunamiRun, driveTsunamiRun, type CoastReading, type Isochrone, type ShoreMark, type TsunamiFrame, type TsunamiPhase, type TsunamiView } from "@/lib/tsunami/run";
import type { TsunamiSource } from "@/lib/tsunami/source";
import type { TsunamiMessage, TsunamiOrder, TsunamiReady, TsunamiUpdate } from "@/lib/tsunami/wire";

/** Ce que l'écran tient d'un calcul qui tourne ailleurs. */
export class TsunamiMirror implements TsunamiView {
  readonly grid: DemGrid;
  readonly nFrames: number;
  readonly frameEveryS: number;
  readonly frames: TsunamiFrame[] = [];
  readonly impacts: SpreadImpact[] = [];
  coast: CoastReading[];
  uplift = 0;
  subsidence = 0;
  shore: ShoreMark[] = [];
  isochrones: Isochrone[] = [];
  wet = false;
  phase: TsunamiPhase = "source";
  done = false;
  aborted = false;

  constructor(
    readonly source: TsunamiSource,
    readonly horizonS: number,
    ready: TsunamiReady,
    private readonly stop: () => void,
  ) {
    this.grid = ready.grid;
    this.nFrames = ready.nFrames;
    this.frameEveryS = ready.frameEveryS;
    this.coast = ready.coast;
  }

  get head(): number {
    return this.frames.length - 1;
  }

  receive(u: TsunamiUpdate): void {
    for (const f of u.frames) this.frames.push(f);
    this.impacts.length = 0;
    for (const i of u.impacts) this.impacts.push(i);
    this.coast = u.coast;
    this.phase = u.phase;
    this.wet = u.wet;
    this.uplift = u.uplift;
    this.subsidence = u.subsidence;
    // Lignes et trait de côte n'arrivent qu'une fois : les garder tels quels évite de les redessiner.
    if (u.isochrones) this.isochrones = u.isochrones;
    if (u.shore) this.shore = u.shore;
    this.done = u.done;
  }

  abort(): void {
    if (this.done || this.aborted) return;
    this.aborted = true;
    this.stop();
  }
}

/** Le calcul sur place, par tranches : il démarre au tour suivant, le temps que l'appelant garde la vue. */
async function startHere(source: TsunamiSource, horizonS: number, onChange: (view: TsunamiView) => void): Promise<TsunamiView> {
  const run = new TsunamiRun(await loadBathymetry(), source, horizonS);
  setTimeout(() => void driveTsunamiRun(run, onChange), 0);
  return run;
}

/**
 * Lance un calcul. La promesse rend la vue dès que le décor est prêt et
 * échoue si la grille de profondeurs manque ; `onChange` est ensuite appelé à
 * chaque lot d'images, et une dernière fois à la fin (`done`) ou si le calcul
 * s'est arrêté (`aborted`).
 */
export function startTsunami(source: TsunamiSource, horizonS: number, onChange: (view: TsunamiView) => void): Promise<TsunamiView> {
  if (typeof Worker === "undefined") return startHere(source, horizonS, onChange);
  let worker: Worker;
  try {
    worker = new Worker(new URL("./tsunami.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return startHere(source, horizonS, onChange);
  }
  return new Promise((resolve, reject) => {
    let mirror: TsunamiMirror | null = null;
    worker.onerror = () => {
      worker.terminate();
      if (!mirror) {
        // Le fil n'a pas démarré : le calcul se fait sur place.
        startHere(source, horizonS, onChange).then(resolve, reject);
        return;
      }
      if (mirror.done || mirror.aborted) return;
      mirror.aborted = true;
      onChange(mirror);
    };
    worker.onmessage = (e: MessageEvent<TsunamiMessage>) => {
      const message = e.data;
      if (message.type === "failed") {
        worker.terminate();
        reject(new Error("bathymétrie absente"));
        return;
      }
      if (message.type === "ready") {
        mirror = new TsunamiMirror(source, horizonS, message, () => worker.terminate());
        resolve(mirror);
        return;
      }
      if (!mirror || mirror.aborted) return;
      mirror.receive(message);
      if (message.done) worker.terminate();
      onChange(mirror);
    };
    worker.postMessage({ source, horizonS } satisfies TsunamiOrder);
  });
}
