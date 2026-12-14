import type { OrsecFailure } from "@/lib/store/slices/orsec";
import type { AnticipationDict } from "@/lib/i18n/areas/anticipation.fr";

/** La phrase qui dit pourquoi un geste du tableau ORSEC n'a pas abouti. */
export function failureText(reason: OrsecFailure, a: AnticipationDict["orsec"]): string {
  if (reason === "denied") return a.err_denied;
  if (reason === "invalid") return a.err_invalid;
  if (reason === "conflict") return a.conflict;
  return a.err_network;
}
