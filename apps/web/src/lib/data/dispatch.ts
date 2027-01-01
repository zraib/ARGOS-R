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
export type NeedLevel = DispatchNeed["level"];
export type NeedCell = DispatchNeed["cell"];

export const NEED_KINDS: readonly QueueKind[] = ["evac", "medical", "unit", "logistics", "shelter"];
export const URGENCIES: readonly Urgency[] = ["urgent", "high", "medium"];

/** Bornes du serveur (`NEED_LIMITS`). */
export const NEED_LIMITS = { label: 160, note: 200 } as const;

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

/**
 * Où en est une demande, dit à celui qui la suit comme à ceux qui y répondent :
 * ce qui la sert se prépare, est en chemin, est arrivé ; ou elle est réglée sur
 * place, refusée par un autre, retirée par son auteur.
 */
export type NeedStage = "open" | "waiting" | "moving" | "arrived" | "settled" | "refused" | "withdrawn";
/** « Engins du génie — Aghbar » : ce qui est demandé, sans le lieu écrit après le tiret. */
export const whatAsked = (label: string): string => label.split(/\s[—–-]\s/)[0];

export function stageOf(need: Pick<DispatchNeed, "status" | "history" | "by" | "served">): NeedStage {
  if (need.status === "served") return need.served?.step ?? "moving";
  if (need.status !== "cancelled") return need.status;
  return need.history.some((e) => e.kind === "cancelled" && e.by !== need.by) ? "refused" : "withdrawn";
}

/** Une demande qui n'attend plus rien : ce qui la sert est arrivé, ou il n'y a plus rien à servir. */
export const isOver = (need: Parameters<typeof stageOf>[0]): boolean => !["open", "waiting", "moving"].includes(stageOf(need));

/** La file rangée selon ce qu'elle attend de ce compte. */
export interface NeedGroups {
  /** À ce compte de répondre. */
  mine: DispatchNeed[];
  /** Elle attend un autre niveau. */
  elsewhere: DispatchNeed[];
  /** Une réponse est partie, pas encore arrivée. */
  coming: DispatchNeed[];
  /** Finies : arrivées, réglées, refusées, retirées. */
  over: DispatchNeed[];
}

/** Dans chaque groupe, l'ordre du serveur : le plus urgent d'abord, puis le plus ancien ; finies, la plus récente d'abord. */
export function groupNeeds(needs: readonly DispatchNeed[]): NeedGroups {
  const out: NeedGroups = { mine: [], elsewhere: [], coming: [], over: [] };
  for (const n of needs) {
    if (isOver(n)) out.over.push(n);
    else if (n.status === "served") out.coming.push(n);
    else if (n.canAnswer || n.canServe) out.mine.push(n);
    else out.elsewhere.push(n);
  }
  return out;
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
