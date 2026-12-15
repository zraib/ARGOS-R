import type { DamageFailure } from "@/lib/store/slices/damage";
import type { ConduiteDict } from "@/lib/i18n/areas/conduite.fr";

/** La phrase qui dit pourquoi un geste du relevé des dommages n'a pas abouti. */
export function failureText(reason: DamageFailure, c: ConduiteDict["damage"]): string {
  if (reason === "denied") return c.err_denied;
  if (reason === "invalid") return c.err_invalid;
  if (reason === "missing") return c.err_missing;
  if (reason === "conflict") return c.err_conflict;
  return c.err_network;
}
