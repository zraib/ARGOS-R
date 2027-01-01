// ============================================================================
// IRIS — le fil où une crue se calcule (ADR 0103)
//
// Reçoit le relief et l'hypothèse, fait courir le calcul et dit à l'écran ce
// qui change (`wire.ts`). Un fil ne sert qu'une demande : l'écran l'arrête en
// le fermant.
// ============================================================================

import { FloodRun, driveFloodRun } from "@/lib/flood/run";
import { FloodTeller, scoutedOf, type FloodMessage, type FloodOrder } from "@/lib/flood/wire";

const port = self as unknown as { postMessage(message: FloodMessage, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<FloodOrder>) => void) | null };

port.onmessage = (e) => {
  void (async () => {
    const run = new FloodRun(e.data.init);
    // Ici, rien d'autre n'attend : de longues tranches.
    if (e.data.kind === "scout") {
      await driveFloodRun(run, () => undefined, 250);
      port.postMessage(scoutedOf(run));
      return;
    }
    const teller = new FloodTeller(run);
    await driveFloodRun(
      run,
      () => {
        const update = teller.next();
        // Les images partent sans copie : ce fil n'y reviendra pas.
        port.postMessage(update, update.frames.map((f) => f.data.buffer as ArrayBuffer));
      },
      80,
    );
  })();
};
