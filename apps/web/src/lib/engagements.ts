// ============================================================================
// ARGOS — engagements d'unités lus sur les missions « ordre »
//
// Un engagement n'existe plus dans le navigateur seul : c'est la mission
// « ordre » ouverte (émise, acceptée ou en cours) qui l'engage (ADR 0007).
// Relevée = ordre annulé par son émetteur ; terminé = ordre clos par l'unité.
// Module pur : ni magasin ni API, testable seul.
// ============================================================================

import type { Mission } from "@/lib/types";
import type { Engagement } from "@/lib/store/shared";

const OUVERTS = new Set<Mission["state"]>(["issued", "accepted", "in_progress"]);

function heure(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Un engagement par unité : l'ordre ouvert le plus récent qui la désigne. */
export function engagementsFromMissions(missions: readonly Mission[]): Engagement[] {
  const parUnite = new Map<string, Engagement>();
  const recents = [...missions].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  for (const m of recents) {
    if (m.kind !== "order" || !OUVERTS.has(m.state) || m.payload.kind !== "order") continue;
    const unitId = m.payload.unitId;
    if (!unitId || parUnite.has(unitId)) continue;
    parUnite.set(unitId, {
      id: m.id,
      unitId,
      incidentId: m.incidentId,
      reason: m.label,
      state: m.state as Engagement["state"],
      ...(m.from.userId ? { issuer: m.from.userId } : {}),
      ...(typeof m.payload.etaMin === "number" ? { etaMin: m.payload.etaMin } : {}),
      time: heure(m.issuedAt),
    });
  }
  return [...parUnite.values()];
}
