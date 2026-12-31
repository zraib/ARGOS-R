// ============================================================================
// IRIS — issue d'un geste d'écriture envoyé à l'API
//
// Le client d'API ne lève PAS sur un refus (403, 404, 422…) : il rend
// `{ data, error, response }`, et `error` peut même rester vide quand le
// serveur refuse sans corps. Il ne lève que si la liaison tombe. Seul le
// statut de la réponse dit donc si le geste a abouti — et aucun écran ne doit
// annoncer un succès sans l'avoir lu.
// ============================================================================

import { tpl } from "@/lib/i18n/format";
import { messageOf } from "@/lib/store/slices/roster";

/** Abouti, refusé faute de droit, rejeté pour une autre raison, ou serveur injoignable. */
export type ApiOutcome = "ok" | "denied" | "rejected" | "offline";

/** Ce qu'un appel du client d'API rend au minimum. */
export interface ApiAnswer {
  response: { ok: boolean; status: number };
}

/** Les trois phrases d'échec du dictionnaire ; `{action}` y nomme le geste tenté. */
export interface FailureDict {
  denied: string;
  rejected: string;
  offline: string;
}

/** Attend un appel d'écriture et en rend l'issue, sans jamais lever. */
export async function apiOutcome(call: Promise<ApiAnswer>): Promise<ApiOutcome> {
  try {
    const { response } = await call;
    if (response.ok) return "ok";
    return response.status === 403 ? "denied" : "rejected";
  } catch {
    return "offline";
  }
}

/** L'issue du geste et, si l'état des choses l'interdit (409), la raison que donne le serveur : elle dit quoi faire. */
export async function apiAttempt(call: Promise<ApiAnswer & { error?: unknown }>): Promise<{ outcome: ApiOutcome; said?: string }> {
  let said: string | undefined;
  const outcome = await apiOutcome(
    call.then((answer) => {
      if (answer.response.status === 409) said = messageOf(answer.error);
      return answer;
    }),
  );
  return said ? { outcome, said } : { outcome };
}

/** Message d'échec à afficher : ce qui s'est passé pour ce geste, puis quoi faire. */
export function failureMessage(dict: FailureDict, outcome: Exclude<ApiOutcome, "ok">, action: string, said?: string): string {
  return said ?? tpl(dict[outcome], { action });
}
