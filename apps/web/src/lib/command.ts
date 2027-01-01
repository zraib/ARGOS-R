// ============================================================================
// IRIS — le dispositif militaire d'un incident, tel que l'écran le lit (ADR 0042)
//
// Miroir de `modules/domain/command.rules.ts` côté API, qui tranche seul. Ici on
// ne fait que dire où en est l'incident et quels gestes proposer à ce compte :
// un geste que le serveur refuserait ne se montre pas.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { distKmExact } from "@/lib/geo";
import type { LogEntryView } from "@/lib/logbook";
import type { Incident, Mission, Unit } from "@/lib/types";
import type { Role } from "@/lib/roles";
import { sideOfRole, sideOfUnit } from "@/lib/sides";

type Schemas = components["schemas"];
export type CommandSeat = Schemas["CommandSeat"];
export type CommandAct = Schemas["CommandAct"];
export type TacticalPost = Schemas["TacticalPost"];

/** Longueur d'une note ou d'un motif, et du nom d'une zone : les limites du serveur. */
export const NOTE_MAX = 400;
export const ZONE_MAX = 80;

/** Les fonctions d'un PC FAR et d'un PC tactique, dans l'ordre où on les désigne ; le chef d'abord, seul obligatoire. */
export const FAR_SEATS = [
  { key: "chef", role: "far_chef" },
  { key: "planification", role: "far_planification" },
  { key: "operations", role: "far_operations" },
  { key: "logistique", role: "far_logistique" },
] as const satisfies readonly { key: string; role: Role }[];
export const PCT_SEATS = [
  { key: "chef", role: "pct_chef" },
  { key: "securite", role: "pct_securite" },
  { key: "operations", role: "pct_operations" },
  { key: "logistique", role: "pct_logistique" },
] as const satisfies readonly { key: string; role: Role }[];

/** Les gestes qui ne demandent qu'une note : une seule fenêtre les porte tous. */
export const COMMAND_ACTS = ["request", "end_proposal", "end", "closure_proposal", "closure_refusal", "closure", "reopening"] as const;
export type CommandActKind = (typeof COMMAND_ACTS)[number];

/** La fenêtre ouverte, où que l'on soit : la fiche, le registre, la mosaïque ou la cloche. */
export type CommandWindow =
  | { kind: "activate" | "tactical" | CommandActKind; incidentId: string }
  | { kind: "seat"; incidentId: string; roles: readonly Role[]; postId?: string }
  | { kind: "relieve"; incidentId: string; matricule: string; name: string; role?: Role }
  | { kind: "employ"; incidentId: string; unitId: string }
  /** Inscrire à la main courante, ou reprendre une ligne. */
  | { kind: "log"; incidentId: string; entry?: LogEntryView }
  | { kind: "strike"; incidentId: string; entry: LogEntryView }
  /** Relever un dommage : pour une opération, ou au point qu'on vient de choisir sur la carte. */
  | { kind: "damage"; incidentId?: string; ll?: [number, number] }
  | { kind: "signal" }
  | { kind: "decide"; signalId: string }
  | { kind: "alert" };

type WithCommand = Pick<Incident, "st" | "archived" | "command" | "closure">;

const isOpen = (i: WithCommand) => i.st !== "closed" && !i.archived;

export function farActive(i: WithCommand): boolean {
  return !!i.command?.far && !i.command.far.ended;
}

/** Le Ministère de l'Intérieur a demandé le dispositif, le COIA n'a pas encore activé de PC FAR. */
export function awaitingFar(i: WithCommand): boolean {
  return isOpen(i) && !!i.command?.requested && !i.command.far;
}

/**
 * Prendre une unité à l'incident dont la fiche la nomme sans ordre : la Place
 * d'Armes ne la retire pas à un PC FAR qui conduit (`authorityOf` du serveur).
 */
export function mayTakeFrom(role: Role, i: WithCommand | undefined): boolean {
  return role !== "place_arme" || !i || !farActive(i);
}

/** Les PC tactiques installés, tant qu'un PC FAR conduit l'incident. */
export function tacticalPosts(i: WithCommand): TacticalPost[] {
  return farActive(i) ? (i.command?.tactical ?? []) : [];
}

/**
 * Un PC FAR conduit et n'a désigné personne à la logistique, ni chez lui ni
 * dans ses PC tactiques : rien de ce qui s'y commande ne partira. Un PC FAR
 * venu d'un autre incident a les siens là-bas : on n'en sait rien ici.
 */
export function lacksLogistics(i: WithCommand): boolean {
  const far = i.command?.far;
  if (!far || far.ended || far.leadId) return false;
  return ![far, ...tacticalPosts(i)].some((p) => p.seats.some((s) => s.role.endsWith("_logistique")));
}

/** Une fonction de chef que personne ne tient : au PC FAR, ou dans l'un de ses PC tactiques. */
export interface VacantChief {
  role: "far_chef" | "pct_chef";
  postId?: string;
}

/**
 * Le PC qui n'a plus de chef, le PC FAR d'abord : désigné ailleurs, son chef est
 * parti sans remplaçant. Un PC FAR venu d'une autre opération se complète là-bas.
 */
export function vacantChief(i: WithCommand): VacantChief | undefined {
  const far = i.command?.far;
  if (!far || far.ended) return undefined;
  if (!far.leadId && !far.seats.some((s) => s.role === "far_chef")) return { role: "far_chef" };
  const post = tacticalPosts(i).find((p) => !p.seats.some((s) => s.role === "pct_chef"));
  return post && { role: "pct_chef", postId: post.id };
}

/** Qui désigne un chef : le COIA les deux, le chef du PC FAR celui d'un PC tactique (`mayDeploy` du serveur). */
export function namesChief(me: CommandAccount, role: VacantChief["role"]): boolean {
  if (!me.can("incidents:update")) return false;
  return me.role === "coia" || me.role === "admin" || me.role === "superadmin" || (me.role === "far_chef" && role === "pct_chef");
}

export type FarState = "none" | "requested" | "active" | "end_proposed" | "ended";

export function farState(i: WithCommand): FarState {
  const far = i.command?.far;
  if (far) return far.ended ? "ended" : far.endProposed ? "end_proposed" : "active";
  return awaitingFar(i) ? "requested" : "none";
}

export interface CommandAccount {
  role: Role;
  matricule: string;
  can: (permission: string) => boolean;
}

/** Les gestes que ce compte peut faire sur cet incident, à l'instant. */
export function commandGestures(i: WithCommand, me: CommandAccount): ("activate" | "tactical" | CommandActKind)[] {
  const civil = sideOfRole(me.role) === "civil";
  const open = isOpen(i);
  const state = farState(i);
  const active = farActive(i);
  const proposed = i.closure?.proposed;
  const mine = proposed?.by.toLowerCase() === me.matricule.toLowerCase();
  const compose = me.can("command:create") && !civil;
  const out: ("activate" | "tactical" | CommandActKind)[] = [];
  if (open && !active && compose) out.push("activate");
  if (open && civil && me.can("command:create") && !active && !awaitingFar(i)) out.push("request");
  if (open && active && me.can("command:update")) out.push("tactical");
  if (open && proposed && me.can("closure:update") && !mine) out.push("closure");
  if (open && proposed && me.can("closure:update")) out.push("closure_refusal");
  if (open && !proposed && me.can("closure:create")) out.push("closure_proposal");
  if (state === "active" && me.can("command:update") && !compose) out.push("end_proposal");
  if (active && compose) out.push("end");
  if (i.st === "closed" && !i.archived && me.can("closure:update")) out.push("reopening");
  return out;
}

export type CommandGesture = ReturnType<typeof commandGestures>[number];

/**
 * Le geste que l'incident attend de ce compte, s'il y en a un : lui seul prend
 * la couleur du bouton principal. Les autres restent possibles, sans presser.
 */
export function pressingGesture(i: WithCommand, gestures: readonly CommandGesture[]): CommandGesture | null {
  const has = (g: CommandGesture) => gestures.includes(g);
  if (has("closure")) return "closure";
  if (has("activate")) return "activate";
  if (has("request")) return "request";
  if (has("end") && i.command?.far?.endProposed) return "end";
  if (has("tactical") && tacticalPosts(i).length === 0) return "tactical";
  return null;
}

/** Ce geste exige-t-il un mot d'explication ? Les mêmes cas que le serveur. */
export function noteRequired(kind: CommandActKind, i: WithCommand): boolean {
  switch (kind) {
    case "closure_proposal":
    case "closure_refusal":
    case "reopening":
      return true;
    case "end":
      return !i.command?.far?.endProposed;
    default:
      return false;
  }
}

/** Les PC FAR en place, à qui confier un incident de plus : celui qui en conduit déjà un autre ne se propose qu'une fois. */
export function standingFar(incidents: readonly Incident[], except: string): Incident[] {
  return incidents.filter((i) => i.id !== except && farActive(i) && !i.command?.far?.leadId);
}

/** Une unité proposée à l'activation, et sa distance à vol d'oiseau. */
export type NearUnit = Unit & { km: number };

/** Combien d'unités l'activation propose : de quoi choisir, pas un annuaire. */
const NEAR_CAP = 6;

/** Les unités militaires disponibles les plus proches de l'incident ; `engaged` porte celles qui ont déjà un ordre. */
export function nearestMilitary(units: readonly Unit[], i: Pick<Incident, "ll">, engaged: ReadonlySet<string> = new Set()): NearUnit[] {
  return units
    .filter((u) => sideOfUnit(u) === "military" && u.dispo !== "deployed" && !engaged.has(u.id))
    .map((u) => ({ ...u, km: distKmExact(u.ll, i.ll) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, NEAR_CAP);
}

/** Où en est une unité affectée : l'ordre d'affectation, puis la tâche que lui donne le PC tactique. */
export interface UnitChain {
  order?: Mission;
  task?: Mission;
}

const OVER = ["declined", "cancelled"];

/** La dernière affectation et la dernière mise en œuvre de chaque unité, refus et annulations écartés. */
export function unitChains(missions: readonly Mission[]): Map<string, UnitChain> {
  const chains = new Map<string, UnitChain>();
  const recent = [...missions].sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
  for (const m of recent) {
    if (OVER.includes(m.state) || (m.payload.kind !== "order" && m.payload.kind !== "task")) continue;
    const chain = chains.get(m.payload.unitId) ?? {};
    if (m.payload.kind === "order") chain.order = m;
    else chain.task = m;
    chains.set(m.payload.unitId, chain);
  }
  return chains;
}

/** Ceux qui mettent en œuvre une unité affectée : les quatre fonctions du PC tactique. */
const EMPLOYERS: readonly Role[] = ["superadmin", "admin", "pct_chef", "pct_securite", "pct_operations", "pct_logistique"];
export function mayEmploy(role: Role): boolean {
  return EMPLOYERS.includes(role);
}
