// ============================================================================
// IRIS — corps d'appartenance des unités (OPSnet par corps)
//
// Cinq corps, dans l'ordre où le terrain les cite : Forces Armées Royales,
// Gendarmerie Royale, Sûreté nationale (DGSN), Protection Civile, Forces
// auxiliaires. Le corps range le réseau d'action et dit de quel côté est
// l'unité, donc qui l'affecte et qui la voit (`lib/sides.ts`). Une unité qui ne l'a pas déclaré tombe dans
// « Corps non déclaré » plutôt que d'être rangée au hasard.
// ============================================================================

import type { ConsoleDict } from "@/lib/i18n/areas/console.fr";
import type { Unit } from "@/lib/types";

export const CORPS = ["far", "gr", "dgsn", "pc", "fa"] as const;
export type Corps = (typeof CORPS)[number];
export type CorpsKey = Corps | "none";

/** Les rangs d'OPSnet, corps déclarés d'abord, « non déclaré » en dernier. */
export const CORPS_ORDER: readonly CorpsKey[] = [...CORPS, "none"];

/** Pictogrammes des corps (trait 24 × 24, comme `lib/icons`). */
export const CORPS_ICONS: Record<CorpsKey, string> = {
  far: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z M8.5 9.5h7 M12 6.5v9",
  gr: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z",
  dgsn: "M12 2l7 3v6c0 5-3.5 8.5-7 11-3.5-2.5-7-6-7-11V5z M12 8l1.2 2.4 2.6.3-1.9 1.8.5 2.6L12 13.9l-2.4 1.2.5-2.6-1.9-1.8 2.6-.3z",
  pc: "M12 3a9 9 0 100 18 9 9 0 000-18z M12 7.5l4.3 7.5H7.7z",
  fa: "M5 4h14v8c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9z M8.5 9.5l3.5 2.5 3.5-2.5 M8.5 13.5L12 16l3.5-2.5",
  none: "M12 3a9 9 0 100 18 9 9 0 000-18z M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.2-1.5 2.2 M12 17h.01",
};

const KNOWN = new Set<string>(CORPS);

/** Le corps d'une unité, « none » s'il n'est pas déclaré (ou inconnu de cette version). */
export function corpsOf(u: Pick<Unit, "corps">): CorpsKey {
  const c = (u as { corps?: string }).corps;
  return c && KNOWN.has(c) ? (c as Corps) : "none";
}

/** Sigle et nom d'un corps, dans la langue de l'écran. */
export function corpsLabel(k: CorpsKey, d: Pick<ConsoleDict, "corps">): { short: string; long: string } {
  return d.corps[k];
}
