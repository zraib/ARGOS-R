import type { PlansFailure } from "@/lib/store/slices/plans";
import type { AnticipationDict } from "@/lib/i18n/areas/anticipation.fr";

/** La phrase qui dit pourquoi un geste du registre des plans n'a pas abouti. */
export function failureText(reason: PlansFailure, a: AnticipationDict["plans"]): string {
  if (reason === "denied") return a.err_denied;
  if (reason === "invalid") return a.err_invalid;
  if (reason === "missing") return a.err_missing;
  if (reason === "conflict") return a.err_conflict;
  return a.err_network;
}
