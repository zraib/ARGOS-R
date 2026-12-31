// ============================================================================
// IRIS — la recherche d'un proche (réponse 74, ADR 0051)
//
// Une famille appelle : elle cherche quelqu'un. L'équipe chargée des Actions
// sociales inscrit la demande ; IRIS cherche à la fois dans les abris, les
// hôpitaux, les disparus déclarés et les morgues, et propose. L'opérateur
// reconnaît la personne, rappelle la famille, et la demande se ferme. Tant
// qu'elle est ouverte, une nouvelle entrée qui lui ressemble alerte l'équipe.
//
//   en recherche → reconnue, famille à rappeler → famille rappelée
//
// Un décès n'est pas annoncé tant que l'identité n'est pas signée, et une
// personne déclarée disparue n'est pas retrouvée : la demande attend.
//
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

import { CLOSENESS, closeness, type Closeness } from "@/modules/families/domain/closeness";
import type { Departure } from "@/modules/families/domain/households";

export const TRACE_SOURCES = ["shelter", "hospital", "field", "morgue"] as const;
export type TraceSource = (typeof TRACE_SOURCES)[number];

/** Ce qu'on sait de la personne à cette trace. */
export const TRACE_STATES = ["sheltered", "left", "injured", "missing", "dead"] as const;
export type TraceState = (typeof TRACE_STATES)[number];

/** Une trace d'une personne ou d'une famille dans les registres d'IRIS. */
export interface Trace {
  /** Stable d'une lecture à l'autre : `family:FA-12`, `victim:VIC-3`, `record:MR-4`. */
  key: string;
  source: TraceSource;
  state: TraceState;
  /** Le nom tel que le registre l'écrit. */
  name: string;
  /** L'abri, l'hôpital ou la morgue ; à défaut le lieu, en clair. */
  place: { id?: string; name: string };
  /** Une famille partie de l'abri : où elle allait. */
  to?: { kind: Departure; name?: string };
  incidentId?: string;
  /** Une famille : combien de personnes. */
  people?: number;
  age?: number;
  sex?: "m" | "f" | "unknown";
  /** Un mort : son identité est signée par une autorité. */
  signed?: boolean;
  /** Un militaire : son unité et le PC FAR suivent aussi sa famille. */
  military?: true;
  /** Le numéro du dossier, pour la morgue et l'hôpital. */
  reference?: string;
  /** Dernier changement (ISO 8601). */
  at: string;
}

export interface Hit extends Trace {
  closeness: Closeness;
}

export interface Sought {
  lastName: string;
  firstName?: string;
  sex?: "m" | "f";
  age?: number;
  /** Où la personne a été vue pour la dernière fois, en clair. */
  lastSeen?: string;
  /** Ce qui aide à la reconnaître : vêtement, cicatrice, téléphone porté. */
  marks?: string;
}

export interface Caller {
  name: string;
  phone: string;
  /** Lien avec la personne cherchée, en clair. */
  link?: string;
}

export const CALL_RESULTS = ["reached", "no_answer"] as const;
export type CallResult = (typeof CALL_RESULTS)[number];

/** Fermée sans rappel : la famille l'a retrouvée, elle renonce, ou l'inscription est une erreur. */
export const CLOSINGS = ["found_by_family", "withdrawn", "mistake"] as const;
export type Closing = (typeof CLOSINGS)[number];

export type RequestStage = "searching" | "located" | "closed";

export interface Signature {
  by: string;
  byName: string;
}

export interface RelativeRequest extends Signature {
  /** « RP-<n> », attribué par le serveur. */
  id: string;
  incidentId: string;
  caller: Caller;
  sought: Sought;
  stage: RequestStage;
  /** Les traces déjà proposées, et quand : une nouvelle se voit. */
  known: Record<string, string>;
  /** « Ce n'est pas elle » : les traces écartées. */
  dismissed: string[];
  /** La trace reconnue, telle qu'elle était ; la lecture la relit dans le registre. */
  match?: Signature & { trace: Trace; at: string };
  calls: (Signature & { at: string; result: CallResult; note?: string })[];
  closed?: Signature & { at: string; how: "informed" | Closing; note?: string };
  /** ISO 8601. */
  at: string;
  updatedAt: string;
  seeded?: boolean;
}

export interface RequestsState {
  items: RelativeRequest[];
  seq: number;
}

export interface RequestInput {
  incidentId: string;
  caller: Caller;
  sought: Sought;
}

export const RELATIVE_LIMITS = { nameChars: 60, phoneChars: 24, textChars: 300, hits: 12, calls: 50, rows: 50_000 } as const;

/** Au-delà de cet écart d'âge, ce n'est pas la même personne. */
const AGE_GAP = 12;

export class RelativeValidationError extends Error {}
export class RelativeConflictError extends Error {}
export class RelativeNotFoundError extends Error {}

export function emptyRequests(): RequestsState {
  return { items: [], seq: 0 };
}

const line = (v: string | undefined, max: number) => v?.replace(/\s+/g, " ").trim().slice(0, max) || undefined;

function callerOf(c: Caller): Caller {
  const name = line(c.name, RELATIVE_LIMITS.nameChars);
  const phone = line(c.phone, RELATIVE_LIMITS.phoneChars);
  if (!name) throw new RelativeValidationError("Écrivez le nom de la personne qui appelle.");
  if (!phone || phone.replace(/\D/g, "").length < 6) throw new RelativeValidationError("Notez le numéro où rappeler la famille.");
  const link = line(c.link, RELATIVE_LIMITS.nameChars);
  return { name, phone, ...(link ? { link } : {}) };
}

function soughtOf(s: Sought): Sought {
  const lastName = line(s.lastName, RELATIVE_LIMITS.nameChars);
  if (!lastName) throw new RelativeValidationError("Écrivez le nom de famille de la personne cherchée.");
  if (s.age !== undefined && (!Number.isInteger(s.age) || s.age < 0 || s.age > 120)) throw new RelativeValidationError("L'âge va de 0 à 120 ans.");
  const firstName = line(s.firstName, RELATIVE_LIMITS.nameChars);
  const lastSeen = line(s.lastSeen, RELATIVE_LIMITS.textChars);
  const marks = line(s.marks, RELATIVE_LIMITS.textChars);
  return {
    lastName,
    ...(firstName ? { firstName } : {}),
    ...(s.sex ? { sex: s.sex } : {}),
    ...(s.age === undefined ? {} : { age: s.age }),
    ...(lastSeen ? { lastSeen } : {}),
    ...(marks ? { marks } : {}),
  };
}

/** Les traces qui peuvent être la personne cherchée, les plus proches d'abord. */
export function search(sought: Sought, traces: readonly Trace[]): Hit[] {
  const hits: Hit[] = [];
  for (const t of traces) {
    const c = closeness(sought, t.name);
    if (!c) continue;
    // Une fiche de famille porte le nom de son chef : ni l'âge ni le sexe n'y sont ceux de la personne cherchée.
    if (sought.sex && t.sex && t.sex !== "unknown" && t.sex !== sought.sex) continue;
    if (sought.age !== undefined && t.age !== undefined && Math.abs(sought.age - t.age) > AGE_GAP) continue;
    hits.push({ ...t, closeness: c });
  }
  return hits.sort((a, b) => CLOSENESS.indexOf(a.closeness) - CLOSENESS.indexOf(b.closeness) || b.at.localeCompare(a.at)).slice(0, RELATIVE_LIMITS.hits);
}

/** Ce que la demande propose : les traces qui ressemblent, sans celles qu'on a écartées. */
export function proposals(r: RelativeRequest, traces: readonly Trace[]): Hit[] {
  const out = new Set(r.dismissed);
  return search(r.sought, traces.filter((t) => !out.has(t.key)));
}

export function find(state: RequestsState, id: string): RelativeRequest {
  const r = state.items.find((x) => x.id === id);
  if (!r) throw new RelativeNotFoundError(`Demande introuvable : ${id}`);
  return r;
}

const put = (state: RequestsState, r: RelativeRequest): RequestsState => ({ ...state, items: state.items.map((x) => (x.id === r.id ? r : x)) });

const seen = (known: Record<string, string>, hits: readonly Hit[], now: string): Record<string, string> => ({
  ...Object.fromEntries(hits.filter((h) => !known[h.key]).map((h) => [h.key, now])),
  ...known,
});

function open(r: RelativeRequest): RelativeRequest {
  if (r.stage === "closed") throw new RelativeConflictError("Cette demande est fermée.");
  const { seeded: _seeded, ...rest } = r;
  return rest;
}

export function ask(state: RequestsState, input: RequestInput, traces: readonly Trace[], author: Signature, now: string): { state: RequestsState; request: RelativeRequest } {
  if (state.items.length >= RELATIVE_LIMITS.rows) throw new RelativeValidationError("Le registre des recherches est plein.");
  const seq = state.seq + 1;
  const sought = soughtOf(input.sought);
  const request: RelativeRequest = {
    id: `RP-${String(seq).padStart(4, "0")}`,
    incidentId: input.incidentId,
    caller: callerOf(input.caller),
    sought,
    stage: "searching",
    known: seen({}, search(sought, traces), now),
    dismissed: [],
    calls: [],
    at: now,
    updatedAt: now,
    ...author,
  };
  return { state: { items: [request, ...state.items], seq }, request };
}

/** Corrige ce qu'on cherche ou qui rappeler. La recherche repart sur les nouveaux noms. */
export function revise(state: RequestsState, r: RelativeRequest, input: { caller?: Caller; sought?: Sought }, traces: readonly Trace[], now: string): { state: RequestsState; request: RelativeRequest } {
  const base = open(r);
  const sought = input.sought ? soughtOf(input.sought) : base.sought;
  const request: RelativeRequest = {
    ...base,
    ...(input.caller ? { caller: callerOf(input.caller) } : {}),
    sought,
    known: seen(base.known, search(sought, traces), base.at),
    updatedAt: now,
  };
  return { state: put(state, request), request };
}

/** « C'est elle » : la famille est à rappeler. */
export function recognise(state: RequestsState, r: RelativeRequest, trace: Trace, author: Signature, now: string): { state: RequestsState; request: RelativeRequest } {
  const request: RelativeRequest = { ...open(r), stage: "located", match: { trace, at: now, ...author }, updatedAt: now };
  request.dismissed = request.dismissed.filter((k) => k !== trace.key);
  return { state: put(state, request), request };
}

/** « Ce n'est pas elle » : la trace ne revient plus ; si elle avait été reconnue, la recherche reprend. */
export function dismiss(state: RequestsState, r: RelativeRequest, key: string, now: string): { state: RequestsState; request: RelativeRequest } {
  const { match, ...rest } = open(r);
  const undone = match?.trace.key === key;
  const request: RelativeRequest = {
    ...rest,
    ...(match && !undone ? { match } : {}),
    stage: match && !undone ? "located" : "searching",
    dismissed: [...new Set([...rest.dismissed, key])],
    updatedAt: now,
  };
  return { state: put(state, request), request };
}

/** Sait-on ce qu'elle est devenue ? Non tant qu'elle est disparue, ni pour un mort dont l'identité n'est pas signée. */
export const conclusive = (t: Trace): boolean => (t.state === "dead" ? t.signed === true : t.state !== "missing");

/**
 * Note un appel à la famille. Jointe et informée, la demande se ferme ; tant
 * qu'on ne sait pas ce que la personne est devenue, elle reste ouverte.
 */
export function call(
  state: RequestsState,
  r: RelativeRequest,
  current: Trace | undefined,
  input: { result: string; note?: string },
  author: Signature,
  now: string,
): { state: RequestsState; request: RelativeRequest } {
  const base = open(r);
  if (!base.match) throw new RelativeConflictError("Reconnaissez d'abord la personne : il n'y a rien à dire à la famille.");
  if (!CALL_RESULTS.includes(input.result as CallResult)) throw new RelativeValidationError("Dites si la famille a répondu.");
  if (base.calls.length >= RELATIVE_LIMITS.calls) throw new RelativeValidationError("Cette demande porte déjà trop d'appels.");
  const note = line(input.note, RELATIVE_LIMITS.textChars);
  const result = input.result as CallResult;
  const told = result === "reached" && conclusive(current ?? base.match.trace);
  const request: RelativeRequest = {
    ...base,
    calls: [...base.calls, { at: now, result, ...(note ? { note } : {}), ...author }],
    ...(told ? { stage: "closed", closed: { at: now, how: "informed", ...author } } : {}),
    updatedAt: now,
  };
  return { state: put(state, request), request };
}

export function close(state: RequestsState, r: RelativeRequest, input: { how: string; note?: string }, author: Signature, now: string): { state: RequestsState; request: RelativeRequest } {
  const base = open(r);
  if (!CLOSINGS.includes(input.how as Closing)) throw new RelativeValidationError("Dites pourquoi la recherche s'arrête.");
  const note = line(input.note, RELATIVE_LIMITS.textChars);
  const request: RelativeRequest = { ...base, stage: "closed", closed: { at: now, how: input.how as Closing, ...(note ? { note } : {}), ...author }, updatedAt: now };
  return { state: put(state, request), request };
}

/** Rouvre une demande fermée : elle reprend où elle en était. */
export function reopen(state: RequestsState, r: RelativeRequest, now: string): { state: RequestsState; request: RelativeRequest } {
  if (r.stage !== "closed") throw new RelativeConflictError("Cette demande est déjà ouverte.");
  const { closed: _closed, seeded: _seeded, ...rest } = r;
  const request: RelativeRequest = { ...rest, stage: rest.match ? "located" : "searching", updatedAt: now };
  return { state: put(state, request), request };
}

/** Ce qu'une relecture apprend : une ressemblance pas encore proposée, ou ce qu'est devenue la personne reconnue. */
export interface News {
  step: "hit" | "outcome";
  request: RelativeRequest;
  trace: Trace;
}

/** Un nom de famille est porté par trop de monde pour alerter seul, sauf si la famille n'a donné que lui. */
const alerts = (r: RelativeRequest, h: Hit): boolean => h.closeness !== "family" || !r.sought.firstName;

/**
 * Relit les demandes ouvertes ; ce qui est nouveau est retenu, pour n'alerter
 * qu'une fois. Une simple parenté de nom s'ajoute aux pistes sans alerter.
 */
export function review(state: RequestsState, traces: readonly Trace[], now: string): { state: RequestsState; news: News[] } {
  const news: News[] = [];
  let moved = false;
  const items = state.items.map((r) => {
    if (r.stage === "located" && r.match) {
      const current = traces.find((t) => t.key === r.match!.trace.key);
      if (!current || !conclusive(current) || conclusive(r.match.trace)) return r;
      moved = true;
      const next = { ...r, match: { ...r.match, trace: current } };
      news.push({ step: "outcome", request: next, trace: current });
      return next;
    }
    if (r.stage !== "searching") return r;
    const fresh = proposals(r, traces).filter((h) => !r.known[h.key]);
    if (fresh.length === 0) return r;
    moved = true;
    const next = { ...r, known: seen(r.known, fresh, now) };
    const first = fresh.find((h) => alerts(r, h));
    if (first) news.push({ step: "hit", request: next, trace: first });
    return next;
  });
  return { state: moved ? { ...state, items } : state, news };
}

export function dropIncident(state: RequestsState, incidentId: string): { state: RequestsState; removed: number } {
  const items = state.items.filter((r) => r.incidentId !== incidentId);
  return { state: { ...state, items }, removed: state.items.length - items.length };
}

export function restoreRequests(raw: unknown): RequestsState {
  const r = raw as Partial<RequestsState> | null | undefined;
  const items = (Array.isArray(r?.items) ? r.items : [])
    .filter((x): x is RelativeRequest => !!x && typeof x.id === "string" && typeof x.incidentId === "string" && typeof x.caller?.phone === "string" && typeof x.sought?.lastName === "string")
    .map((x) => ({ ...x, known: x.known ?? {}, dismissed: x.dismissed ?? [], calls: x.calls ?? [] }));
  const top = Math.max(0, ...items.map((x) => Number(x.id.replace(/\D/g, "")) || 0));
  return { items, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
