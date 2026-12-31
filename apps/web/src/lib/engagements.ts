// ============================================================================
// ARGOS — engagements d'unités lus sur les missions « ordre »
//
// Un engagement n'existe plus dans le navigateur seul : c'est la mission
// « ordre » ouverte (émise, acceptée ou en cours) qui l'engage (ADR 0007).
// Relevée = ordre annulé par celui qui l'a donné, ou au-dessus ; terminé = ordre clos par l'unité.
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

/** L'unité dont parle un ordre ou une tâche. */
export function unitOf(m: Pick<Mission, "payload">): string {
  return m.payload.kind === "order" || m.payload.kind === "task" ? m.payload.unitId : "";
}

/** Le libellé d'un ordre sans le nom de l'unité, là où l'écran l'écrit déjà. */
export function saidOf(label: string, unitName: string | undefined): string {
  return unitName && label.startsWith(`${unitName} — `) ? label.slice(unitName.length + 3) : label;
}

/** L'empêchement qui attend une décision, s'il y en a un. */
export function pendingImpediment(m: Pick<Mission, "impediments" | "state">) {
  const last = m.impediments?.at(-1);
  return last && !last.decision && OUVERTS.has(m.state) ? last : undefined;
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
      ...(typeof m.payload.etaMin === "number" ? { etaMin: m.payload.etaMin } : {}),
      at: m.issuedAt,
      mission: m,
    });
  }
  return [...parUnite.values()];
}

/** L'incident sur le lieu duquel l'unité est arrivée : elle part de là, plus de sa garnison. */
export function onSiteOf(unitId: string, engagements: readonly Engagement[]): string | undefined {
  return engagements.find((e) => e.unitId === unitId && e.mission?.milestones.some((x) => x.key === "on_site"))?.incidentId;
}

/** Les unités là où elles sont : sur le lieu de leur opération une fois arrivées, sinon à leur garnison. */
export function unitsInPlace<U extends { id: string; ll: [number, number] }>(units: readonly U[], incidents: readonly Pick<Incident, "id" | "ll">[], engagements: readonly Engagement[]): U[] {
  return units.map((u) => {
    const at = incidents.find((i) => i.id === onSiteOf(u.id, engagements));
    return at?.ll ? { ...u, ll: at.ll } : u;
  });
}

type Sheet = Pick<Incident, "id" | "responders" | "subIncidents">;

/** Les unités que la fiche nomme, sous-incidents compris. */
export const unitsNamedOn = (i: Sheet): string[] => [...(i.responders?.units ?? []), ...(i.subIncidents ?? []).flatMap((s) => s.responders?.units ?? [])];

/** Les unités au travail sur un incident, chacune une fois : sa fiche d'abord, puis les ordres. */
export function unitsOn(incident: Sheet, engagements: readonly Engagement[]): string[] {
  return [...new Set([...unitsNamedOn(incident), ...engagements.filter((e) => e.incidentId === incident.id).map((e) => e.unitId)])];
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
    for (const unitId of new Set(unitsNamedOn(i))) {
      const c = byUnit.get(unitId);
      if (!c) byUnit.set(unitId, { unitId, incidentIds: [i.id] });
      else if (!c.incidentIds.includes(i.id)) c.incidentIds.push(i.id);
    }
  }
  // Une unité empêchée attend une décision : elle passe devant.
  const waits = (c: Commitment) => (c.order?.mission && pendingImpediment(c.order.mission) ? 0 : 1);
  return [...byUnit.values()].sort((a, b) => waits(a) - waits(b));
}
