// ============================================================================
// IRIS — les besoins d'un abri, choisis dans une liste (ADR 0035)
//
// Comme les aptitudes d'une unité : des besoins types qu'on coche, dans le
// même ordre partout, et une remarque libre pour ce que la liste ne dit pas.
// Le serveur garde les deux (`needItems`, `needs`) ; ici, on les lit pour les
// écrans. Module pur.
// ============================================================================

import type { Shelter } from "@/lib/data/modules";

export const SHELTER_NEEDS = [
  "eau",
  "vivres",
  "couvertures",
  "tentes",
  "medical",
  "sanitaires",
  "eclairage",
  "chauffage",
  "vetements",
  "enfance",
  "psy",
  "personnel",
] as const;
export type ShelterNeed = (typeof SHELTER_NEEDS)[number];

/** Une remarque vide ou « — » ne dit rien. */
export function needsRemark(needs: string | undefined | null): string {
  const t = (needs ?? "").trim();
  return t === "—" || t === "-" ? "" : t;
}

/** Les besoins cochés, dans l'ordre de la liste, sans doublon. */
export function orderedNeeds(items: readonly string[] | undefined | null): ShelterNeed[] {
  const set = new Set(items ?? []);
  return SHELTER_NEEDS.filter((n) => set.has(n));
}

/**
 * Les besoins d'un abri en une phrase : les besoins cochés, puis la
 * remarque. Vide s'il n'y a rien — l'écran dit alors « aucun besoin ».
 */
export function shelterNeedsText(
  s: Pick<Shelter, "needs"> & { needItems?: readonly string[] | null },
  labels: Readonly<Record<ShelterNeed, string>>,
): string {
  const parts = orderedNeeds(s.needItems).map((n) => labels[n]);
  const remark = needsRemark(s.needs);
  if (remark) parts.push(remark);
  return parts.join(", ");
}
