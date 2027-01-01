import type { PlansResult } from "@/lib/store/slices/plans";
import type { AnticipationDict } from "@/lib/i18n/areas/anticipation.fr";

/** Pourquoi un geste du registre des plans n'a pas abouti : le motif du serveur, ou la phrase de l'écran. */
export function failureText(r: Extract<PlansResult, { ok: false }>, a: AnticipationDict["plans"]): string {
  if (r.message) return r.message;
  return { denied: a.err_denied, invalid: a.err_invalid, missing: a.err_missing, conflict: a.err_conflict, network: a.err_network }[r.reason];
}
