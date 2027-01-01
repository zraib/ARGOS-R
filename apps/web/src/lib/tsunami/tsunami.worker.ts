// ============================================================================
// IRIS — le fil où un tsunami se calcule
//
// Reçoit une source et un horizon, charge la grille de profondeurs servie par
// la station, fait courir le calcul et dit à l'écran ce qui change
// (`wire.ts`). Un fil ne sert qu'un calcul : l'écran l'arrête en le fermant.
// ============================================================================

import { loadBathymetry } from "@/lib/tsunami/bathy";
import { TsunamiRun, driveTsunamiRun } from "@/lib/tsunami/run";
import { TsunamiTeller, readyOf, type TsunamiMessage, type TsunamiOrder } from "@/lib/tsunami/wire";

const port = self as unknown as { postMessage(message: TsunamiMessage): void; onmessage: ((e: MessageEvent<TsunamiOrder>) => void) | null };

port.onmessage = (e) => {
  void (async () => {
    let run: TsunamiRun;
    try {
      run = new TsunamiRun(await loadBathymetry(), e.data.source, e.data.horizonS);
    } catch {
      port.postMessage({ type: "failed" });
      return;
    }
    port.postMessage(readyOf(run));
    const teller = new TsunamiTeller(run);
    // Ici, rien d'autre n'attend : de longues tranches, un message par lot d'images.
    await driveTsunamiRun(run, () => port.postMessage(teller.next()), 80);
  })();
};
