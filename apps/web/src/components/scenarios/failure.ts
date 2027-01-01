import type { ScenariosResult } from "@/lib/store/slices/scenarios";
import type { SimulationDict } from "@/lib/i18n/areas/simulation.fr";

/** Pourquoi un geste du registre des scénarios n'a pas abouti : le motif du serveur, ou la phrase de l'écran. */
export function failureText(r: Extract<ScenariosResult, { ok: false }>, d: SimulationDict["scen"]): string {
  if (r.message) return r.message;
  return { denied: d.err_denied, invalid: d.err_invalid, missing: d.err_missing, conflict: d.err_conflict, network: d.err_network }[r.reason];
}
