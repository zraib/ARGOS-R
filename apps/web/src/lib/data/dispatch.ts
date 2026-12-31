// ============================================================================
// IRIS — la file du répartiteur : types du contrat et lectures pures de l'écran
//
// Les besoins viennent de `/dispatch/needs` (ADR 0024). Ce fichier ne fait que
// les ranger, sans état : les règles qui comptent sont celles du serveur. Les
// mouvements de transport ont leur propre fichier (`lib/transport.ts`).
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { Side } from "@/lib/sides";

type Schemas = components["schemas"];

/** La file telle que `/dispatch/needs` la sert. */
export type DispatchBoardView = Schemas["DispatchBoardView"];
export type DispatchNeed = Schemas["NeedView"];
/** Les demandes d'une entité, et le côté qui y répond, telles que `/dispatch/requests` les sert. */
export type EntityRequests = Schemas["EntityRequestsView"];
export type NeedEvent = DispatchNeed["history"][number];
export type QueueKind = DispatchNeed["kind"];
export type Urgency = DispatchNeed["urgency"];
export type NeedStatus = DispatchNeed["status"];

export const NEED_KINDS: readonly QueueKind[] = ["evac", "logistics", "shelter"];
export const URGENCIES: readonly Urgency[] = ["urgent", "high", "medium"];

/** Bornes du serveur (`NEED_LIMITS`). */
export const NEED_LIMITS = { label: 160, note: 200 } as const;

/** Une ligne de la file du bureau : un besoin qui attend, inscrit par la conduite ou demandé par une entité. */
export interface QueueItem {
  id: string;
  kind: QueueKind;
  label: string;
  incidentId: string;
  /** Où servir le besoin [longitude, latitude]. */
  target: [number, number];
  /** Nature de l'incident, d'où la recommandation tire les capacités attendues. */
  type: string;
  urgency: Urgency;
  /** Le côté qui demande, et celui qui répond. */
  from: Side;
  to: Side;
  /** L'entité qui demande, par la voix de son responsable (ADR 0043) ; absente d'un besoin inscrit par la conduite. */
  entity?: string;
}

/** Un incident tel que la file en a besoin : sa nature. */
interface IncidentRef {
  id: string;
  type: string;
}

/** La file du bureau, telle que le serveur la range : le plus urgent d'abord, puis le plus ancien. */
export function queueOf(needs: readonly DispatchNeed[], incidents: readonly IncidentRef[]): QueueItem[] {
  return needs
    .filter((n) => n.status === "open")
    .map((n) => ({
      id: n.id,
      kind: n.kind,
      label: n.label,
      incidentId: n.incidentId,
      target: n.target,
      type: n.incidentType || incidents.find((i) => i.id === n.incidentId)?.type || "industrial",
      urgency: n.urgency,
      from: n.from,
      to: n.to,
      ...(n.entity ? { entity: n.entity.name } : {}),
    }));
}

/** Les besoins sortis de la file (servis, annulés), le plus récent d'abord : l'ordre du serveur. */
export function closedNeeds(needs: readonly DispatchNeed[]): DispatchNeed[] {
  return needs.filter((n) => n.status !== "open");
}

/** L'identifiant du besoin que le serveur vient d'ajouter (absent avant, présent après). */
export function createdNeedId(before: readonly DispatchNeed[], after: readonly DispatchNeed[]): string | null {
  const known = new Set(before.map((n) => n.id));
  return after.find((n) => !known.has(n.id))?.id ?? null;
}

/** Le dernier retour dans la file : pourquoi le besoin attend de nouveau. */
export function lastReopen(need: DispatchNeed): NeedEvent | null {
  for (let i = need.history.length - 1; i >= 0; i--) {
    const e = need.history[i];
    if (e.kind === "served") return null;
    if (e.kind === "reopened") return e;
  }
  return null;
}

/** Une demande passe d'un côté à l'autre (du PC opérationnel au PC FAR, ou l'inverse). */
export function crossesSides(n: { from?: Side; to?: Side }): boolean {
  return n.from !== undefined && n.to !== undefined && n.from !== n.to;
}

/**
 * Ce compte peut-il retirer ou refuser ce besoin ? Le sien toujours ; celui
 * d'un autre avec le droit de modifier la file, s'il vient de son côté ou lui
 * est adressé (la règle du serveur).
 */
export function mayAnswer(n: { by: string; from: Side; to: Side }, me: { matricule?: string; side: Side; canEdit: boolean }): boolean {
  if (n.by === me.matricule) return true;
  return me.canEdit && (n.from === me.side || n.to === me.side);
}
