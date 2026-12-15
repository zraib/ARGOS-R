import type { IcsFailure } from "@/lib/store/slices/ics";
import type { ConduiteDict } from "@/lib/i18n/areas/conduite.fr";

/** La phrase qui dit pourquoi un geste sur un formulaire ICS n'a pas abouti. */
export function failureText(reason: IcsFailure, c: ConduiteDict["ics"]): string {
  if (reason === "denied") return c.err_denied;
  if (reason === "invalid") return c.err_invalid;
  if (reason === "missing") return c.err_missing;
  if (reason === "conflict") return c.err_conflict;
  return c.err_network;
}
