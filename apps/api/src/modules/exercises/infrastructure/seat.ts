// ============================================================================
// IRIS — côté exercice : ce que fait le processus lancé par la station
//
// Il écoute sur un port libre de la machine, dit lequel, reçoit les comptes, et
// s'arrête quand la station s'arrête (child-world.ts tient l'autre bout).
// ============================================================================

import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import type { AccountsMessage, ReadyMessage } from "@/modules/exercises/infrastructure/child-world";
import { UsersService } from "@/modules/iam/users.service";

export async function serveExercise(app: INestApplication): Promise<void> {
  process.on("message", (m: AccountsMessage) => {
    if (m?.type === "accounts") app.get(UsersService).adopt(m.registry);
  });
  // La station a disparu sans prévenir : l'exercice enregistre et s'en va.
  process.on("disconnect", () => void app.close().finally(() => process.exit(0)));
  await app.listen(0, "127.0.0.1");
  const ready: ReadyMessage = { type: "ready", port: (app.getHttpServer().address() as AddressInfo).port };
  process.send?.(ready);
}
