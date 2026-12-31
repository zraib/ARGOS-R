// ============================================================================
// IRIS — la file du répartiteur : types du contrat et lectures pures de l'écran
//
// Les besoins viennent de `/dispatch/needs` (ADR 0024). Ce fichier ne fait que
// les ranger, sans état : les règles qui comptent sont celles du serveur. Les
// mouvements de transport ont leur propre fichier (`lib/transport.ts`).
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { Mission } from "@/lib/types";
import type { Side } from "@/lib/sides";

type Schemas = components["schemas"];

/** La file telle que `/dispatch/needs` la sert. */
export type DispatchBoardView = Schemas["DispatchBoardView"];
export type DispatchNeed = Schemas["NeedView"];
export type NeedEvent = DispatchNeed["history"][number];
export type QueueKind = DispatchNeed["kind"];
export type Urgency = DispatchNeed["urgency"];
export type NeedStatus = DispatchNeed["status"];

export const NEED_KINDS: readonly QueueKind[] = ["evac", "logistics", "shelter"];
export const URGENCIES: readonly Urgency[] = ["urgent", "high", "medium"];

/** Bornes du serveur (`NEED_LIMITS`). */
export const NEED_LIMITS = { label: 160, note: 200 } as const;

/**
 * Une ligne de la file du bureau : un besoin tenu par le serveur, ou une
 * demande de moyens émise depuis le terrain (une mission). Les deux arrivent
 * au MÊME endroit : un répartiteur n'a pas deux files à surveiller.
 */
export interface QueueItem {
  id: string;
  /** `need` : besoin de la file ; `request` : demande de moyens du terrain. */
  source: "need" | "request";
  kind: QueueKind;
  label: string;
  incidentId: string;
  /** Où servir le besoin [longitude, latitude]. */
  target: [number, number];
  /** Nature de l'incident, d'où la recommandation tire les capacités attendues. */
  type: string;
  urgency: Urgency;
  /** Qui demande, et à qui : absents d'une demande du terrain (une mission entre militaires ou entre civils). */
  from?: Side;
  to?: Side;
}

/** Un incident tel que la file en a besoin : son point et sa nature. */
interface IncidentRef {
  id: string;
  ll: [number, number];
  type: string;
}

/** Point de repli d'une demande dont l'incident n'est pas lu (centre du Royaume). */
const CENTRE: [number, number] = [-7.6, 31.9];

/**
 * La file du bureau : les demandes du terrain d'abord, puis les besoins qui
 * attendent (déjà rangés par le serveur : le plus urgent, puis le plus ancien).
 */
export function queueOf(needs: readonly DispatchNeed[], requests: readonly Mission[], incidents: readonly IncidentRef[]): QueueItem[] {
  const fromField: QueueItem[] = requests.map((m) => {
    const urg = m.payload.kind === "resource_request" ? m.payload.urgency : "medium";
    const inc = incidents.find((i) => i.id === m.incidentId);
    return {
      id: m.id,
      source: "request",
      kind: "logistics",
      label: m.label,
      incidentId: m.incidentId,
      target: inc?.ll ?? CENTRE,
      type: inc?.type ?? "industrial",
      // La recommandation ne connaît que trois niveaux : « high » d'une
      // demande devient « urgent » pour ne pas la faire passer sous les besoins.
      urgency: urg === "high" ? "urgent" : urg === "low" ? "medium" : "high",
    };
  });
  const open: QueueItem[] = needs
    .filter((n) => n.status === "open")
    .map((n) => ({
      id: n.id,
      source: "need",
      kind: n.kind,
      label: n.label,
      incidentId: n.incidentId,
      target: n.target,
      type: n.incidentType || incidents.find((i) => i.id === n.incidentId)?.type || "industrial",
      urgency: n.urgency,
      from: n.from,
      to: n.to,
    }));
  return [...fromField, ...open];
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
