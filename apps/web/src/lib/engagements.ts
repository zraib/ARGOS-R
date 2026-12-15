// ============================================================================
// ARGOS — engagements d'unités lus sur les missions « ordre »
//
// Un engagement n'existe plus dans le navigateur seul : c'est la mission
// « ordre » ouverte (émise, acceptée ou en cours) qui l'engage (ADR 0007).
// Relevée = ordre annulé par son émetteur ; terminé = ordre clos par l'unité.
//
// Une unité est AU TRAVAIL sur un incident si sa fiche la nomme ou si un ordre
// ouvert l'y envoie. Chaque écran compte avec cette règle : la mosaïque lisait
// la fiche seule, la répartition les ordres seuls, et les deux se
// contredisaient.
// Module pur : ni magasin ni API, testable seul.
// ============================================================================

import { isActiveIncident } from "@/lib/derive";
import type { Incident, Mission } from "@/lib/types";
import type { Engagement } from "@/lib/store/shared";

const OUVERTS = new Set<Mission["state"]>(["issued", "accepted", "in_progress"]);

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
      at: m.issuedAt,
    });
  }
  return [...parUnite.values()];
}

type Sheet = Pick<Incident, "id" | "responders" | "subIncidents">;

/** Les unités que la fiche nomme, sous-incidents compris. */
const named = (i: Sheet): string[] => [...(i.responders?.units ?? []), ...(i.subIncidents ?? []).flatMap((s) => s.responders?.units ?? [])];

/** Les unités au travail sur un incident, chacune une fois : sa fiche d'abord, puis les ordres. */
export function unitsOn(incident: Sheet, engagements: readonly Engagement[]): string[] {
  return [...new Set([...named(incident), ...engagements.filter((e) => e.incidentId === incident.id).map((e) => e.unitId)])];
}

/** Une unité au travail : les incidents où elle sert, et l'ordre ouvert qui l'y envoie s'il y en a un. */
export interface Commitment {
  unitId: string;
  incidentIds: string[];
  order?: Engagement;
}

/** Les unités au travail sur les incidents actifs, une ligne par unité ; les ordres ouverts d'abord. */
export function commitmentsOf(incidents: readonly Incident[], engagements: readonly Engagement[]): Commitment[] {
  const byUnit = new Map<string, Commitment>(engagements.map((e) => [e.unitId, { unitId: e.unitId, incidentIds: [e.incidentId], order: e }]));
  for (const i of incidents) {
    if (!isActiveIncident(i)) continue;
    for (const unitId of new Set(named(i))) {
      const c = byUnit.get(unitId);
      if (!c) byUnit.set(unitId, { unitId, incidentIds: [i.id] });
      else if (!c.incidentIds.includes(i.id)) c.incidentIds.push(i.id);
    }
  }
  return [...byUnit.values()];
}
