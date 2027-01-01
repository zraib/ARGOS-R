// ============================================================================
// IRIS — les noms de moyens militaires qu'un texte cite
//
// Un texte écrit par un militaire peut être lu par des civils (un communiqué,
// le motif d'un renvoi, le nom d'un barrage). Il ne doit pas leur apprendre un
// moyen qu'IRIS leur cache.
// ============================================================================

import type { DomainService } from "@/modules/domain/domain.service";

/** Les noms trop courts (« H2 ») se trouveraient partout. */
const SHORTEST_NAME = 4;

type Names = Pick<DomainService, "listMeansNames" | "sideOf" | "findIncident">;

/** Le nom d'un moyen militaire que ce texte cite, partagé ou non. */
export function militaryNameIn(domain: Names, text: string): string | undefined {
  return named(domain, text, () => true);
}

/** Le nom d'un moyen militaire que les autorités civiles de cette opération ne voient pas. */
export function hiddenNameIn(domain: Names, incidentId: string, text: string): string | undefined {
  return hiddenNamesIn(domain, incidentId, text)[0];
}

/** Tous ces noms, pour un texte long : les corriger un par un, refus après refus, n'en finirait pas. */
export function hiddenNamesIn(domain: Names, incidentId: string, text: string): string[] {
  const shared = new Set((domain.findIncident(incidentId)?.shares ?? []).map((s) => `${s.kind}:${s.id}`));
  return allNamed(domain, text, (key) => !shared.has(key));
}

const named = (domain: Names, text: string, counts: (key: string) => boolean): string | undefined => allNamed(domain, text, counts)[0];

function allNamed(domain: Names, text: string, counts: (key: string) => boolean): string[] {
  return domain
    .listMeansNames()
    .filter((m) => m.nom.length >= SHORTEST_NAME && text.includes(m.nom) && counts(`${m.kind}:${m.id}`) && domain.sideOf(m.kind, m.id) !== "civil")
    .map((m) => m.nom);
}
