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
export type NeedLevel = DispatchNeed["level"];
export type NeedCell = DispatchNeed["cell"];

export const NEED_KINDS: readonly QueueKind[] = ["evac", "medical", "unit", "logistics", "shelter"];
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
  /** Où elle attend, et la cellule qui la traite (ADR 0045). */
  level: NeedLevel;
  cell: NeedCell;
  /** Elle est à ce compte : il y répond, ou y affecte une unité. */
  mine: boolean;
  /** Le délai de réponse est passé : le niveau au-dessus est alerté. */
  late: boolean;
  /** L'entité qui demande, par la voix de son responsable (ADR 0043) ; absente d'un besoin inscrit par la conduite. */
  entity?: string;
}

/** Un incident tel que la file en a besoin : sa nature. */
interface IncidentRef {
  id: string;
  type: string;
}

/**
 * La file du bureau : d'abord ce qui attend une réponse de ce compte, puis ce
 * que d'autres niveaux tiennent ; dans chaque groupe, l'ordre du serveur (le
 * plus urgent d'abord, puis le plus ancien).
 */
export function queueOf(needs: readonly DispatchNeed[], incidents: readonly IncidentRef[]): QueueItem[] {
  const open = needs.filter((n) => n.status === "open");
  const mine = (n: DispatchNeed) => n.canAnswer || n.canServe;
  return [...open.filter(mine), ...open.filter((n) => !mine(n))]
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
      level: n.level,
      cell: n.cell,
      mine: mine(n),
      late: n.alertedAt !== null,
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

/** Les niveaux par où une demande est passée, le dernier étant celui où elle attend. */
export function levelsOf(need: Pick<DispatchNeed, "history" | "level">): NeedLevel[] {
  const passed = need.history.filter((e) => (e.kind === "created" || e.kind === "forwarded") && e.level).map((e) => e.level as NeedLevel);
  return passed.at(-1) === need.level ? passed : [...passed, need.level];
}

/** Ce que devient une demande, dit à celui qui la suit : refusée par un autre, ou retirée par son auteur. */
export type NeedOutcome = "open" | "served" | "settled" | "refused" | "withdrawn";
export function outcomeOf(need: Pick<DispatchNeed, "status" | "history" | "by">): NeedOutcome {
  if (need.status !== "cancelled") return need.status;
  return need.history.some((e) => e.kind === "cancelled" && e.by !== need.by) ? "refused" : "withdrawn";
}

/** Qui IRIS a alerté, faute de réponse : le niveau au-dessus, ou l'État-major général au-dessus du sommet. */
export function alertedWho(need: Pick<DispatchNeed, "history" | "level" | "alertedAt">): NeedLevel | "top" | null {
  if (!need.alertedAt) return null;
  const level = need.history.filter((e) => e.kind === "alerted").at(-1)?.level;
  return !level || level === need.level ? "top" : level;
}

/**
 * Le premier niveau d'une demande qu'on s'apprête à faire : la règle du
 * serveur (`domain/levels.ts`), pour dire à qui elle ira avant de l'envoyer.
 */
export function firstLevel(
  asker: "entity" | "command",
  to: Side,
  incident: { command?: { far?: { ended?: unknown }; tactical?: readonly unknown[] } } | undefined,
  attached = false,
): NeedLevel {
  if (attached) return "hospital";
  if (to === "civil") return "pco";
  const far = !!incident?.command?.far && !incident.command.far.ended;
  if (asker === "entity" && far && (incident?.command?.tactical?.length ?? 0) > 0) return "pct";
  return far ? "far" : "coia";
}
