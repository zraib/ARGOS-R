// ============================================================================
// IRIS — la porte de l'exercice : `/api/exercise-world/…`
//
// Le poste parle toujours à la même adresse. Ce qui commence par ce préfixe va
// au processus de l'exercice, et à lui seul. La porte vérifie trois choses : le
// jeton est celui de l'exercice, le compte est encore en service dans la
// station, et la demande ne touche ni aux comptes ni au registre des exercices
// (domain/refusals.ts).
// ============================================================================

import { request as send, type IncomingMessage, type ServerResponse } from "node:http";
import { langOf, translate } from "@/common/i18n/translate";
import { refusedInExercise } from "@/modules/exercises/domain/refusals";
import type { ChildProcessWorld } from "@/modules/exercises/infrastructure/child-world";
import type { ExerciseAccounts } from "@/modules/exercises/ports/exercises.ports";

export const EXERCISE_PREFIX = "/api/exercise-world";

/** Ce que l'écran doit savoir : sortir de l'exercice, y rentrer, ou renoncer à ce geste. */
export type ExerciseRefusal = "exercise_closed" | "exercise_pass" | "exercise_real_only";

function refuse(req: IncomingMessage, res: ServerResponse, status: number, code: ExerciseRefusal, message: string): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify({ statusCode: status, code, message: translate(message, langOf(req.headers["accept-language"])) }));
}

/** En-têtes propres à une liaison : ils ne passent pas à la suivante. */
const HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"]);

export function exerciseProxy(world: Pick<ChildProcessWorld, "port" | "holderOf">, accounts: Pick<ExerciseAccounts, "isActive">) {
  // Monté sous le préfixe : `req.url` commence à `/api/…`.
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const port = world.port();
    if (!port) return refuse(req, res, 503, "exercise_closed", "L'exercice est fermé.");
    const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? "")?.[1];
    const username = bearer ? await world.holderOf(bearer) : undefined;
    if (!username || !accounts.isActive(username)) return refuse(req, res, 401, "exercise_pass", "Ce jeton n'ouvre pas l'exercice.");
    const path = (req.url ?? "/").split("?")[0];
    if (refusedInExercise(req.method ?? "GET", path)) return refuse(req, res, 403, "exercise_real_only", "Cela se fait dans le réel : revenez-y d'abord.");

    const out = send(
      { host: "127.0.0.1", port, method: req.method, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${port}` } },
      (answer) => {
        res.statusCode = answer.statusCode ?? 502;
        for (const [name, value] of Object.entries(answer.headers)) {
          // La station a déjà dit quelles origines elle sert.
          if (value === undefined || HOP.has(name) || name.startsWith("access-control-") || name === "vary") continue;
          res.setHeader(name, value);
        }
        // Un flux temps réel reste ouvert sans rien dire : ses en-têtes partent tout de suite.
        res.flushHeaders();
        answer.pipe(res);
      },
    );
    out.on("error", () => (res.headersSent ? res.destroy() : refuse(req, res, 503, "exercise_closed", "L'exercice ne répond plus.")));
    res.on("close", () => out.destroy());
    req.pipe(out);
  };
}
