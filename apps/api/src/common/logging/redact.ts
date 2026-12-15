// ============================================================================
// IRIS — ce que le journal des requêtes ne doit jamais écrire
//
// Le journal HTTP (pino-http) écrit chaque requête avec ses en-têtes : sans
// masque, le jeton de session de CHAQUE compte (en-tête `Authorization`)
// finissait en clair dans les journaux du conteneur, lisibles par quiconque
// lit `docker logs` — et valables huit heures. Les en-têtes qui portent un
// secret, et les paramètres d'adresse qui en portent un, sont masqués avant
// l'écriture.
// ============================================================================

import type { IncomingMessage, ServerResponse } from "node:http";
import type { Options } from "pino-http";

/** Ce qui remplace un secret dans le journal. */
export const LOG_CENSOR = "[masqué]";

/** Les champs masqués d'une ligne de journal (chemins pino). */
export const LOG_REDACT_PATHS: readonly string[] = [
  "req.headers.authorization",
  'req.headers["proxy-authorization"]',
  "req.headers.cookie",
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
];

/** Paramètres d'adresse qui portent un secret. */
const SECRET_PARAMS = ["access_token", "token", "jwt", "api_key", "apikey", "key", "password", "secret"];
const SECRET_IN_URL = new RegExp(`([?&](?:${SECRET_PARAMS.join("|")})=)[^&#]*`, "gi");

/** Une adresse dont les paramètres secrets sont masqués (`/x?token=abc` → `/x?token=[masqué]`). */
export function maskUrl(url: string): string {
  return url.replace(SECRET_IN_URL, `$1${LOG_CENSOR}`);
}

/** Une requête telle que le sérialiseur standard la rend (le reste est conservé tel quel). */
interface SerializedRequest {
  url?: string;
  query?: Record<string, unknown>;
  [field: string]: unknown;
}

/** Masque les secrets portés par l'adresse d'une requête déjà sérialisée. */
export function maskRequest<T extends SerializedRequest>(req: T): T {
  if (typeof req.url === "string") req.url = maskUrl(req.url);
  if (req.query && typeof req.query === "object") {
    const query: Record<string, unknown> = { ...req.query };
    for (const k of Object.keys(query)) if (SECRET_PARAMS.includes(k.toLowerCase())) query[k] = LOG_CENSOR;
    req.query = query;
  }
  return req;
}

/** Les options de masquage du journal HTTP, à fondre dans la configuration de pino-http. */
export function httpLogRedaction(): Pick<Options<IncomingMessage, ServerResponse>, "redact" | "serializers"> {
  return {
    redact: { paths: [...LOG_REDACT_PATHS], censor: LOG_CENSOR },
    // pino-http passe ici la requête déjà sérialisée (méthode, adresse, en-têtes…).
    serializers: { req: (req: SerializedRequest) => maskRequest(req) },
  };
}
