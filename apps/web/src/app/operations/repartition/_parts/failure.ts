import type { DispatchResult } from "@/lib/store/slices/dispatch";
import type { ConduiteDict } from "@/lib/i18n/areas/conduite.fr";

/** Pourquoi un geste sur la file n'a pas abouti : les mots du serveur s'il en a, sinon les nôtres. */
export function failureText({ reason, message }: Extract<DispatchResult, { ok: false }>, c: ConduiteDict["dispatch"]): string {
  return message ?? { denied: c.err_denied, invalid: c.err_invalid, missing: c.err_missing, conflict: c.err_conflict, network: c.err_network }[reason];
}
