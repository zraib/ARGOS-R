import type { TriageFailure } from "@/lib/store/slices/triage";
import type { ConduiteDict } from "@/lib/i18n/areas/conduite.fr";

/** La phrase qui dit pourquoi un geste du triage n'a pas abouti. */
export function failureText(reason: TriageFailure, c: ConduiteDict["triage"]): string {
  if (reason === "denied") return c.err_denied;
  if (reason === "invalid") return c.err_invalid;
  if (reason === "missing") return c.err_missing;
  if (reason === "conflict") return c.err_conflict;
  return c.err_network;
}
