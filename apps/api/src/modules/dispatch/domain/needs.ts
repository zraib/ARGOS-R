// ============================================================================
// IRIS — les besoins de la file du répartiteur
//
// Règles pures, sans NestJS ni stockage (ADR 0024).
//
// Un besoin est ce qu'une opération réclame : une évacuation, de la logistique,
// de quoi tenir un abri. Il appartient à UN incident, porte une urgence et un
// point où le servir (par défaut, celui de l'incident).
//
// Il attend à un NIVEAU (`levels.ts`), qui le règle ou le transmet, et finit
// d'une de trois façons :
// - servi : une unité est engagée pour lui (un ordre part vers elle), ou un
//   convoi le lui apporte (ADR 0094) ;
// - réglé : le niveau y répond avec ce qu'il a, et dit comment ;
// - annulé : son auteur le retire, ou le niveau le refuse, motif à l'appui.
//
// Un besoin servi n'est pas figé : si l'ordre qui le sert tombe (l'unité le
// refuse, son émetteur la relève) ou si le convoi est annulé, le besoin revient
// dans la file. Sinon il resterait « servi » par un moyen qui n'y va pas. Et
// servi n'est pas arrivé : l'unité sur place ou le convoi reçu le dit
// (`arrivedAt`), et c'est là que la demande finit.
// ============================================================================

import { NEED_LEVELS, alertAt, type NeedLevel } from "@/modules/dispatch/domain/levels";

/** Nature du besoin : vivres et matériel, évacuation sanitaire, moyens médicaux, unités, places d'abri. Elle désigne la cellule qui le traite. */
export type NeedKind = "logistics" | "evac" | "medical" | "unit" | "shelter";
export const NEED_KINDS: readonly NeedKind[] = ["logistics", "evac", "medical", "unit", "shelter"];

/** Urgence, de la plus forte à la plus faible. */
export type NeedUrgency = "urgent" | "high" | "medium";
export const NEED_URGENCIES: readonly NeedUrgency[] = ["urgent", "high", "medium"];

/** Où en est le besoin : dans la file, servi par une unité, réglé sans unité, annulé. */
export type NeedStatus = "open" | "served" | "settled" | "cancelled";
export const NEED_STATUSES: readonly NeedStatus[] = ["open", "served", "settled", "cancelled"];

/** Pourquoi un besoin servi revient dans la file : l'ordre a été refusé, ou annulé. */
export type NeedReopenCause = "declined" | "cancelled";
export const NEED_REOPEN_CAUSES: readonly NeedReopenCause[] = ["declined", "cancelled"];

/** Qui agit : le compte de la session, jamais un nom saisi dans la requête. */
export interface NeedActor {
  username: string;
  /** Nom affiché au moment du geste (grade et nom). */
  name: string;
}

/** Le convoi qui sert le besoin. */
export interface NeedConvoy {
  /** « TR-<n> ». */
  id: string;
  label: string;
}

/** Ce qui sert le besoin : l'unité engagée, ou le convoi. */
export interface NeedAssignment {
  /** Vide quand c'est un convoi. */
  unitId: string;
  /** Nom de l'unité au moment de l'engagement. */
  unitName: string;
  /** L'ordre émis vers l'unité (mission « M-… ») ; vide pour un convoi. */
  missionId: string;
  convoy?: NeedConvoy;
  /** Quand il est attendu, si on l'a dit. */
  etaAt: string | null;
  /** Arrivé sur place : la demande est satisfaite. */
  arrivedAt: string | null;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
}

/** Nature d'un geste de l'historique. */
export type NeedEventKind = "created" | "forwarded" | "alerted" | "served" | "arrived" | "settled" | "cancelled" | "reopened";
export const NEED_EVENT_KINDS: readonly NeedEventKind[] = ["created", "forwarded", "alerted", "served", "arrived", "settled", "cancelled", "reopened"];

/** Un geste sur le besoin. */
export interface NeedEvent {
  kind: NeedEventKind;
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
  /** Unité engagée (servi) ou dont l'ordre est tombé (revenu dans la file). */
  unitId?: string;
  /** L'ordre émis (servi) ou tombé (revenu dans la file). */
  missionId?: string;
  /** Le convoi parti pour lui, arrivé, ou annulé. */
  convoy?: NeedConvoy;
  /** Pourquoi le besoin est revenu dans la file. */
  cause?: NeedReopenCause;
  /** À qui la demande est transmise, ou qui IRIS alerte ; à la création, le premier niveau. */
  level?: NeedLevel;
  /** Motif : de l'engagement, du règlement, de l'annulation, ou du refus de l'unité. */
  note?: string;
}

/**
 * Les deux côtés d'une demande (`shared/sides.ts`) : le PC FAR et le COIA
 * servent un besoin avec des moyens militaires, le PC opérationnel avec des
 * moyens civils.
 */
export type NeedSide = "military" | "civil";
export const NEED_SIDES: readonly NeedSide[] = ["military", "civil"];

/** Les entités qui demandent en leur nom : celles qu'un compte responsable tient. */
export type NeedEntityKind = "hospital" | "field_hospital" | "unit" | "shelter" | "morgue" | "equipment";
export const NEED_ENTITY_KINDS: readonly NeedEntityKind[] = ["hospital", "field_hospital", "unit", "shelter", "morgue", "equipment"];

/** L'entité au nom de laquelle un responsable demande ; son nom est celui du moment de la demande. */
export interface NeedEntity {
  kind: NeedEntityKind;
  id: string;
  name: string;
}

/** L'hôpital de rattachement qui répond d'abord aux demandes de son hôpital de campagne. */
export interface NeedHospital {
  id: string;
  name: string;
}

/**
 * L'article du stock d'un hôpital de campagne que la demande veut regarnir
 * (ADR 0056) : c'est par lui que l'arrivée se note, une fois la réponse reçue.
 */
export interface NeedSupply {
  itemId: string;
  qty: number;
}

/** Un besoin de la file. */
export interface DispatchNeed {
  /** « REQ-<n> », attribué par le serveur. */
  id: string;
  /** Le côté qui demande. */
  from: NeedSide;
  /** Le côté du niveau où elle attend : c'est lui qui sert, ou refuse avec un motif. */
  to: NeedSide;
  /** Le niveau où elle attend, ou celui qui y a répondu. */
  level: NeedLevel;
  /** Depuis quand elle attend à ce niveau (ISO 8601). */
  since: string;
  /** Quand IRIS a alerté le niveau au-dessus, faute de réponse ; `null` sinon. */
  alertedAt: string | null;
  /** Le PC qui l'a inscrite ; absent pour la demande d'une entité. */
  origin?: NeedLevel;
  /** L'hôpital de rattachement par où elle passe, pour un hôpital de campagne. */
  hospital?: NeedHospital;
  /** L'entité qui demande, quand c'est son responsable qui l'inscrit ; absente pour un besoin de la conduite. */
  entity?: NeedEntity;
  /** L'article demandé, quand la demande part d'un stock. */
  supply?: NeedSupply;
  kind: NeedKind;
  urgency: NeedUrgency;
  /** Ce qui est demandé, et où (« Évacuation 14 blessés graves — Douar Tnirt »). */
  label: string;
  incidentId: string;
  /** Où servir le besoin [longitude, latitude]. */
  target: [number, number];
  status: NeedStatus;
  /** L'engagement en cours ; null tant que le besoin n'est pas servi. */
  served: NeedAssignment | null;
  /** Motif de l'annulation ; vide tant que le besoin n'est pas annulé. */
  cancelNote: string;
  /** Comment le besoin a été réglé sans unité ; vide sinon. */
  settleNote: string;
  /** Création (ISO 8601) et auteur. */
  createdAt: string;
  by: string;
  byName: string;
  /** Dernier geste (ISO 8601). */
  updatedAt: string;
  /** Gestes, du plus ancien au plus récent. */
  history: NeedEvent[];
  /** Besoin de démonstration (retiré quand `SEED_DEMO_DATA=off`). */
  seeded?: boolean;
}

/** L'état tenu par le module. */
export interface DispatchState {
  needs: DispatchNeed[];
  /** Compteur des identifiants attribués (jamais réutilisés). */
  seq: number;
}

/** Création : ce qui est demandé, pour quel incident, avec quelle urgence ; le point est facultatif. */
export interface NewNeedInput {
  kind: unknown;
  urgency: unknown;
  label: unknown;
  incidentId: unknown;
  target?: unknown;
  /** L'article de stock demandé, déjà retrouvé par l'adaptateur. */
  supply?: NeedSupply;
}

/** Le chemin que le cas d'usage a trouvé pour un besoin : d'où il part, où il arrive. */
export interface NeedRoute {
  from: NeedSide;
  to: NeedSide;
  level: NeedLevel;
  origin?: NeedLevel;
  entity?: NeedEntity;
  hospital?: NeedHospital;
}

/** L'unité engagée et l'ordre émis vers elle. */
export interface ServeInput {
  unitId: string;
  unitName: string;
  missionId: string;
  /** Motif de l'engagement, déjà validé (`reasonOf`). */
  reason: string;
  etaAt: string | null;
}

/** Ce qui sert un besoin : l'ordre donné à une unité, ou un convoi. */
export type NeedCarrier = { missionId: string } | { convoyId: string };

export const NEED_LIMITS = {
  labelChars: 160,
  /** Motifs (engagement, annulation). */
  noteChars: 200,
  /** Gestes gardés par besoin ; les plus anciens sortent au-delà (sauf la création). */
  history: 30,
  /** Besoins au plus sur la station. */
  needs: 5000,
} as const;

export function emptyDispatchState(): DispatchState {
  return { needs: [], seq: 0 };
}

/** Une saisie refusée : ce qui ne va pas, en une phrase. */
export class NeedValidationError extends Error {}

/** Le besoin (ou l'incident, ou l'unité) visé n'existe pas. */
export class NeedNotFoundError extends Error {}

/** Le geste n'a pas de sens dans l'état présent du besoin. */
export class NeedStateError extends Error {}

/** Retirer le besoin inscrit par un autre, sans en avoir le droit. */
export class NeedOwnerError extends Error {}

/** Espaces de tête et de queue retirés, blancs internes ramenés à un seul. */
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

function kindOf(input: unknown): NeedKind {
  if (!NEED_KINDS.includes(input as NeedKind)) throw new NeedValidationError(`Nature attendue : ${NEED_KINDS.join(", ")}.`);
  return input as NeedKind;
}

function urgencyOf(input: unknown): NeedUrgency {
  if (!NEED_URGENCIES.includes(input as NeedUrgency)) throw new NeedValidationError(`Urgence attendue : ${NEED_URGENCIES.join(", ")}.`);
  return input as NeedUrgency;
}

/** À qui l'on demande ; par défaut, aux militaires. */
export function askedSide(input: unknown): NeedSide {
  if (input === undefined || input === null) return "military";
  if (!NEED_SIDES.includes(input as NeedSide)) throw new NeedValidationError(`Destinataire attendu : ${NEED_SIDES.join(", ")}.`);
  return input as NeedSide;
}

function labelOf(input: unknown): string {
  if (input !== undefined && typeof input !== "string") throw new NeedValidationError("L'objet du besoin est un texte.");
  const label = clean(input);
  if (!label) throw new NeedValidationError("L'objet du besoin est requis.");
  if (label.length > NEED_LIMITS.labelChars) throw new NeedValidationError(`Objet : ${NEED_LIMITS.labelChars} caractères au plus.`);
  return label;
}

/** Un motif obligatoire (engagement, annulation), nettoyé et borné. */
export function reasonOf(input: unknown, what: string): string {
  if (input !== undefined && typeof input !== "string") throw new NeedValidationError(`${what} : un texte est attendu.`);
  const reason = clean(input);
  if (!reason) throw new NeedValidationError(`${what} : requis.`);
  if (reason.length > NEED_LIMITS.noteChars) throw new NeedValidationError(`${what} : ${NEED_LIMITS.noteChars} caractères au plus.`);
  return reason;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Un point [longitude, latitude] valide. */
export function isPoint(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length === 2 && finite(v[0]) && finite(v[1]) && Math.abs(v[0]) <= 180 && Math.abs(v[1]) <= 90;
}

function targetOf(input: unknown, fallback: [number, number]): [number, number] {
  if (input === undefined || input === null) return [fallback[0], fallback[1]];
  if (!isPoint(input)) throw new NeedValidationError("Le point est [longitude, latitude], en degrés.");
  return [input[0], input[1]];
}

/**
 * Ajoute un geste à l'historique, dans sa limite. La création reste toujours
 * en tête : c'est elle qui dit qui a inscrit le besoin.
 */
function withEvent(history: readonly NeedEvent[], event: NeedEvent): NeedEvent[] {
  const next = [...history, event];
  if (next.length <= NEED_LIMITS.history) return next;
  const [first, ...rest] = next;
  return first.kind === "created" ? [first, ...rest.slice(rest.length - (NEED_LIMITS.history - 1))] : next.slice(-NEED_LIMITS.history);
}

function find(state: DispatchState, id: string): number {
  const index = state.needs.findIndex((n) => n.id === id);
  if (index < 0) throw new NeedNotFoundError(`Besoin ${id} introuvable.`);
  return index;
}

function replaceAt(state: DispatchState, index: number, need: DispatchNeed): DispatchState {
  const needs = [...state.needs];
  needs[index] = need;
  return { ...state, needs };
}

/**
 * Inscrit un besoin dans la file. L'incident a été vérifié par le cas d'usage
 * (il existe, et le compte le voit), qui donne aussi son point : le domaine ne
 * connaît pas les incidents.
 */
export function createNeed(
  state: DispatchState,
  input: NewNeedInput,
  incidentPoint: [number, number],
  route: NeedRoute,
  actor: NeedActor,
  at: string,
  id: string,
): DispatchState {
  const kind = kindOf(input.kind);
  const urgency = urgencyOf(input.urgency);
  const label = labelOf(input.label);
  const incidentId = clean(input.incidentId);
  if (!incidentId) throw new NeedValidationError("L'incident est requis.");
  const target = targetOf(input.target, incidentPoint);
  if (state.needs.length >= NEED_LIMITS.needs) throw new NeedStateError(`La station tient ${NEED_LIMITS.needs} besoins au plus.`);
  const need: DispatchNeed = {
    id,
    from: route.from,
    to: route.to,
    level: route.level,
    since: at,
    alertedAt: null,
    ...(route.origin ? { origin: route.origin } : {}),
    ...(route.hospital ? { hospital: { ...route.hospital } } : {}),
    ...(route.entity ? { entity: { ...route.entity } } : {}),
    ...(input.supply ? { supply: { itemId: input.supply.itemId, qty: input.supply.qty } } : {}),
    kind,
    urgency,
    label,
    incidentId,
    target,
    status: "open",
    served: null,
    cancelNote: "",
    settleNote: "",
    createdAt: at,
    by: actor.username,
    byName: actor.name,
    updatedAt: at,
    history: [{ kind: "created", at, by: actor.username, byName: actor.name, level: route.level }],
  };
  return { ...state, needs: [...state.needs, need] };
}

/** Qui le sert, tel qu'un refus le nomme. */
const servedBy = (need: DispatchNeed): string => need.served?.convoy?.label || need.served?.unitName || need.served?.unitId || "une unité";

/**
 * Le besoin attend-il encore dans la file ? Vérifié AVANT d'émettre l'ordre
 * qui le servira : un besoin déjà servi ou annulé ne fait partir aucun ordre.
 */
export function assertOpen(state: DispatchState, id: string): DispatchNeed {
  const need = state.needs[find(state, id)];
  if (need.status === "served") throw new NeedStateError(`Le besoin ${id} est déjà servi par ${servedBy(need)}.`);
  if (need.status === "settled") throw new NeedStateError(`Le besoin ${id} est déjà réglé.`);
  if (need.status === "cancelled") throw new NeedStateError(`Le besoin ${id} est annulé.`);
  return need;
}

/** Le niveau transmet au niveau au-dessus : le délai de réponse repart de zéro. */
export function forwardNeed(state: DispatchState, id: string, to: { level: NeedLevel; side: NeedSide }, note: unknown, actor: NeedActor, at: string): DispatchState {
  const need = assertOpen(state, id);
  const said = clean(note).slice(0, NEED_LIMITS.noteChars);
  const event: NeedEvent = { kind: "forwarded", at, by: actor.username, byName: actor.name, level: to.level, ...(said ? { note: said } : {}) };
  return replaceAt(state, find(state, id), { ...need, level: to.level, to: to.side, since: at, alertedAt: null, updatedAt: at, history: withEvent(need.history, event) });
}

/** Le niveau y répond avec ce qu'il a, sans engager d'unité : il dit comment. */
export function settleNeed(state: DispatchState, id: string, note: unknown, level: NeedLevel, actor: NeedActor, at: string): DispatchState {
  const need = assertOpen(state, id);
  const said = reasonOf(note, "Ce qui a été fait");
  const event: NeedEvent = { kind: "settled", at, by: actor.username, byName: actor.name, level, note: said };
  return replaceAt(state, find(state, id), { ...need, status: "settled", settleNote: said, updatedAt: at, history: withEvent(need.history, event) });
}

/** Les besoins dont le délai de réponse est passé, et pour lesquels personne n'a encore été alerté. */
export function overdueNeeds(state: DispatchState, now: string): DispatchNeed[] {
  return state.needs.filter((n) => n.status === "open" && n.alertedAt === null && alertAt(n) <= now);
}

/** IRIS alerte le niveau au-dessus : le besoin reste où il est, et on ne l'alerte qu'une fois par niveau. */
export function alertNeed(state: DispatchState, id: string, level: NeedLevel, actor: NeedActor, at: string): DispatchState {
  const need = assertOpen(state, id);
  const event: NeedEvent = { kind: "alerted", at, by: actor.username, byName: actor.name, level };
  return replaceAt(state, find(state, id), { ...need, alertedAt: at, history: withEvent(need.history, event) });
}

/** Le besoin est servi : une unité est engagée, l'ordre est parti. */
export function serveNeed(state: DispatchState, id: string, input: ServeInput, actor: NeedActor, at: string): DispatchState {
  assertOpen(state, id);
  const index = find(state, id);
  const need = state.needs[index];
  const served: NeedAssignment = { unitId: input.unitId, unitName: input.unitName, missionId: input.missionId, etaAt: input.etaAt, arrivedAt: null, at, by: actor.username, byName: actor.name };
  const event: NeedEvent = { kind: "served", at, by: actor.username, byName: actor.name, unitId: input.unitId, missionId: input.missionId, note: input.reason };
  return replaceAt(state, index, { ...need, status: "served", served, updatedAt: at, history: withEvent(need.history, event) });
}

/** Le besoin est servi : un convoi l'apporte. */
export function serveByConvoy(state: DispatchState, id: string, convoy: NeedConvoy, actor: NeedActor, at: string): DispatchState {
  const need = assertOpen(state, id);
  const served: NeedAssignment = { unitId: "", unitName: "", missionId: "", convoy: { ...convoy }, etaAt: null, arrivedAt: null, at, by: actor.username, byName: actor.name };
  const event: NeedEvent = { kind: "served", at, by: actor.username, byName: actor.name, convoy: { ...convoy } };
  return replaceAt(state, find(state, id), { ...need, status: "served", served, updatedAt: at, history: withEvent(need.history, event) });
}

/** Le besoin que cet ordre ou ce convoi sert, tant que rien n'est arrivé. */
export function carriedBy(state: DispatchState, carrier: NeedCarrier): DispatchNeed | undefined {
  return state.needs.find(
    (n) => n.status === "served" && n.served !== null && !n.served.arrivedAt && ("missionId" in carrier ? n.served.missionId === carrier.missionId && !n.served.convoy : n.served.convoy?.id === carrier.convoyId),
  );
}

/** L'unité est sur place, le convoi est arrivé. Rend l'état tel quel si aucun besoin ne l'attend. */
export function arriveNeed(state: DispatchState, carrier: NeedCarrier, actor: NeedActor, at: string): DispatchState {
  const need = carriedBy(state, carrier);
  if (!need?.served) return state;
  const { convoy, unitId, missionId } = need.served;
  const event: NeedEvent = { kind: "arrived", at, by: actor.username, byName: actor.name, ...(convoy ? { convoy: { ...convoy } } : { unitId, missionId }) };
  return replaceAt(state, find(state, need.id), { ...need, served: { ...need.served, arrivedAt: at }, updatedAt: at, history: withEvent(need.history, event) });
}

/** Le besoin quitte la file sans engagement, motif à l'appui. */
export function cancelNeed(state: DispatchState, id: string, note: unknown, actor: NeedActor, at: string): DispatchState {
  const index = find(state, id);
  const need = state.needs[index];
  if (need.status === "served") {
    if (need.served?.arrivedAt) throw new NeedStateError(`Le besoin ${id} est satisfait : ${servedBy(need)} est sur place.`);
    if (need.served?.convoy) throw new NeedStateError(`Le besoin ${id} est servi par le convoi « ${servedBy(need)} » : annulez-le d'abord.`);
    throw new NeedStateError(`Le besoin ${id} est servi par ${servedBy(need)} : relevez-la d'abord.`);
  }
  if (need.status === "settled") throw new NeedStateError(`Le besoin ${id} est déjà réglé.`);
  if (need.status === "cancelled") throw new NeedStateError(`Le besoin ${id} est déjà annulé.`);
  const reason = reasonOf(note, "Motif de l'annulation");
  const event: NeedEvent = { kind: "cancelled", at, by: actor.username, byName: actor.name, note: reason };
  return replaceAt(state, index, { ...need, status: "cancelled", cancelNote: reason, updatedAt: at, history: withEvent(need.history, event) });
}

/**
 * L'ordre qui servait un besoin est tombé (refusé par l'unité, annulé par son
 * émetteur), ou le convoi est annulé : le besoin revient dans la file. Ce qui
 * est arrivé l'est : une unité relevée après coup ne rouvre rien. Rend l'état
 * tel quel (même objet) si aucun besoin n'attend ce moyen.
 */
export function reopenNeed(state: DispatchState, carrier: NeedCarrier, cause: NeedReopenCause, note: string, actor: NeedActor, at: string): DispatchState {
  const need = carriedBy(state, carrier);
  if (!need?.served) return state;
  const { convoy, unitId, missionId } = need.served;
  const reason = clean(note).slice(0, NEED_LIMITS.noteChars);
  const event: NeedEvent = {
    kind: "reopened",
    at,
    by: actor.username,
    byName: actor.name,
    ...(convoy ? { convoy: { ...convoy } } : { unitId, missionId }),
    cause,
    ...(reason ? { note: reason } : {}),
  };
  return replaceAt(state, find(state, need.id), { ...need, status: "open", served: null, since: at, alertedAt: null, updatedAt: at, history: withEvent(need.history, event) });
}

/** Les entités qui restent ouvertes quand l'opération se ferme : elles hébergent, elles soignent, elles gardent. */
const OUTLASTS: readonly NeedEntityKind[] = ["hospital", "field_hospital", "shelter", "morgue"];

/** L'opération close, cette demande attend-elle encore ? Celle d'un abri, oui ; celle d'un PC ou d'une unité relevée, non (ADR 0061). */
export const outlastsIncident = (need: DispatchNeed): boolean => !!need.entity && OUTLASTS.includes(need.entity.kind);

/** Retire les besoins d'un incident supprimé ; rend le nombre retiré. */
export function removeIncidentNeeds(state: DispatchState, incidentId: string): { state: DispatchState; removed: number } {
  const needs = state.needs.filter((n) => n.incidentId !== incidentId);
  return { state: needs.length === state.needs.length ? state : { ...state, needs }, removed: state.needs.length - needs.length };
}

/** Numéro d'un identifiant « REQ-<n> » (0 s'il n'en a pas). */
export function needNumber(id: string): number {
  return Number(/^REQ-(\d+)$/.exec(id)?.[1] ?? 0);
}

const URGENCY_RANK: Record<NeedUrgency, number> = { urgent: 0, high: 1, medium: 2 };

/**
 * L'ordre de la file : d'abord les besoins qui attendent, le plus urgent en
 * tête puis celui qui attend depuis le plus longtemps ; ensuite ceux qui en
 * sont sortis, le plus récent d'abord.
 */
export function compareNeeds(a: DispatchNeed, b: DispatchNeed): number {
  const openA = a.status === "open";
  const openB = b.status === "open";
  if (openA !== openB) return openA ? -1 : 1;
  if (openA) {
    return URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || a.createdAt.localeCompare(b.createdAt) || needNumber(a.id) - needNumber(b.id);
  }
  return b.updatedAt.localeCompare(a.updatedAt) || needNumber(b.id) - needNumber(a.id);
}

/** Relit un état enregistré : ce qui est illisible est écarté, jamais inventé. */
export function restoreDispatchState(raw: unknown): DispatchState {
  const base = emptyDispatchState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<DispatchState>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const level = (v: unknown): NeedLevel | undefined => (NEED_LEVELS.includes(v as NeedLevel) ? (v as NeedLevel) : undefined);
  const convoy = (v: unknown): { convoy?: NeedConvoy } => {
    const c = v && typeof v === "object" ? (v as Partial<NeedConvoy>) : {};
    return str(c.id) ? { convoy: { id: str(c.id), label: str(c.label) || str(c.id) } } : {};
  };
  const event = (v: unknown): NeedEvent | null => {
    if (!v || typeof v !== "object") return null;
    const e = v as Partial<NeedEvent>;
    if (!NEED_EVENT_KINDS.includes(e.kind as NeedEventKind) || typeof e.at !== "string") return null;
    return {
      kind: e.kind as NeedEventKind,
      at: e.at,
      by: str(e.by),
      byName: str(e.byName),
      ...(str(e.unitId) ? { unitId: str(e.unitId) } : {}),
      ...(str(e.missionId) ? { missionId: str(e.missionId) } : {}),
      ...convoy(e.convoy),
      ...(NEED_REOPEN_CAUSES.includes(e.cause as NeedReopenCause) ? { cause: e.cause } : {}),
      ...(level(e.level) ? { level: level(e.level) } : {}),
      ...(str(e.note) ? { note: str(e.note) } : {}),
    };
  };
  const entity = (v: unknown): NeedEntity | null => {
    const e = v && typeof v === "object" ? (v as Partial<NeedEntity>) : {};
    return NEED_ENTITY_KINDS.includes(e.kind as NeedEntityKind) && str(e.id) ? { kind: e.kind as NeedEntityKind, id: str(e.id), name: str(e.name) || str(e.id) } : null;
  };
  const needs: DispatchNeed[] = [];
  const seen = new Set<string>();
  for (const v of Array.isArray(r.needs) ? r.needs : []) {
    if (!v || typeof v !== "object") continue;
    const n = v as Partial<DispatchNeed>;
    if (typeof n.id !== "string" || seen.has(n.id) || !NEED_KINDS.includes(n.kind as NeedKind) || !NEED_URGENCIES.includes(n.urgency as NeedUrgency)) continue;
    if (!NEED_STATUSES.includes(n.status as NeedStatus) || !str(n.incidentId) || !str(n.label) || !isPoint(n.target)) continue;
    if (typeof n.createdAt !== "string" || typeof n.updatedAt !== "string") continue;
    const s = n.served as Partial<NeedAssignment> | null | undefined;
    const served: NeedAssignment | null =
      n.status === "served" && s && typeof s === "object" && ((str(s.unitId) && str(s.missionId)) || convoy(s.convoy).convoy) && typeof s.at === "string"
        ? {
            unitId: str(s.unitId),
            unitName: str(s.unitName),
            missionId: str(s.missionId),
            ...convoy(s.convoy),
            etaAt: str(s.etaAt) || null,
            arrivedAt: str(s.arrivedAt) || null,
            at: s.at,
            by: str(s.by),
            byName: str(s.byName),
          }
        : null;
    // Un besoin « servi » sans engagement lisible n'est servi par personne : il revient dans la file.
    const status: NeedStatus = n.status === "served" && !served ? "open" : (n.status as NeedStatus);
    const history = (Array.isArray(n.history) ? n.history : [])
      .map(event)
      .filter((e): e is NeedEvent => e !== null)
      .slice(-NEED_LIMITS.history);
    const asker = entity(n.entity);
    const to: NeedSide = NEED_SIDES.includes(n.to as NeedSide) ? (n.to as NeedSide) : "military";
    const h = n.hospital && typeof n.hospital === "object" && str(n.hospital.id) ? { id: str(n.hospital.id), name: str(n.hospital.name) || str(n.hospital.id) } : undefined;
    // Un besoin d'avant les niveaux attend au PC qui servait déjà son côté ; un hôpital inconnu ne répond de rien.
    const at = level(n.level);
    const waits = at && (at !== "hospital" || h) ? at : to === "civil" ? "pco" : "far";
    seen.add(n.id);
    needs.push({
      id: n.id,
      // Un besoin inscrit avant que son côté soit noté est militaire, de part et d'autre : il se tait pour les civils.
      from: NEED_SIDES.includes(n.from as NeedSide) ? (n.from as NeedSide) : "military",
      to,
      level: waits,
      since: str(n.since) || n.updatedAt,
      alertedAt: str(n.alertedAt) || null,
      ...(level(n.origin) ? { origin: level(n.origin) } : {}),
      ...(h ? { hospital: h } : {}),
      ...(asker ? { entity: asker } : {}),
      ...(n.supply && str(n.supply.itemId) && finite(n.supply.qty) ? { supply: { itemId: str(n.supply.itemId), qty: n.supply.qty } } : {}),
      kind: n.kind as NeedKind,
      urgency: n.urgency as NeedUrgency,
      label: str(n.label),
      incidentId: str(n.incidentId),
      target: [n.target[0], n.target[1]],
      status,
      served,
      cancelNote: status === "cancelled" ? str(n.cancelNote) : "",
      settleNote: status === "settled" ? str(n.settleNote) : "",
      createdAt: n.createdAt,
      by: str(n.by),
      byName: str(n.byName),
      updatedAt: n.updatedAt,
      history,
      ...(n.seeded === true ? { seeded: true } : {}),
    });
  }
  // Le compteur ne repart jamais sous un identifiant déjà attribué.
  const saved = typeof r.seq === "number" && Number.isFinite(r.seq) && r.seq >= 0 ? Math.floor(r.seq) : 0;
  return { needs, seq: Math.max(saved, ...needs.map((n) => needNumber(n.id))) };
}
