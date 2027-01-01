// ============================================================================
// IRIS — les arrivées annoncées à un abri par le terrain (ADR 0092)
//
// Un bâtiment est inhabitable : ceux qui y vivaient sont orientés vers un abri.
// L'abri les attend, les inscrit famille par famille, et l'on sait à tout
// moment combien sont arrivés. L'annonce ne compte personne dans l'abri : seul
// le registre des familles compte.
//
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

import { FamilyConflictError, FamilyNotFoundError, FamilyValidationError, type FamilyAuthor } from "@/modules/families/domain/households";

export const ARRIVAL_LIMITS = { people: 5_000, placeChars: 160, rows: 20_000 } as const;

export interface Arrival {
  /** « AR-<n> », attribué par le serveur. */
  id: string;
  shelterId: string;
  incidentId: string;
  /** La fiche de dommages du bâtiment qu'ils quittent. */
  damageId?: string;
  /** D'où ils viennent, en clair : ce que l'abri lit. */
  from: string;
  people: number;
  /** Ceux que l'abri a inscrits. */
  received: number;
  /** ISO 8601. */
  at: string;
  by: string;
  byName: string;
  /** Ceux qui manquent ne viendront plus : l'annonce est close, par l'abri ou par qui l'avait faite. */
  closed?: FamilyAuthor & { at: string };
  seeded?: boolean;
}

export interface ArrivalsState {
  items: Arrival[];
  seq: number;
}

export interface ArrivalInput {
  shelterId: string;
  incidentId: string;
  damageId?: string;
  from: string;
  people: number;
}

export const emptyArrivals = (): ArrivalsState => ({ items: [], seq: 0 });

/** Ceux qu'on attend encore. */
export const awaited = (a: Arrival): number => (a.closed ? 0 : Math.max(0, a.people - a.received));

/** Ceux dont l'annonce répond : attendus ou inscrits ; close, seulement ceux qui sont venus. */
export const sentBy = (a: Arrival): number => (a.closed ? a.received : Math.max(a.people, a.received));

export const pendingFor = (state: ArrivalsState, shelterId: string): Arrival[] =>
  state.items.filter((a) => a.shelterId === shelterId && awaited(a) > 0).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));

/** Les personnes attendues dans un abri, toutes annonces confondues : leurs places sont prises. */
export const awaitedIn = (state: ArrivalsState, shelterId: string): number => pendingFor(state, shelterId).reduce((n, a) => n + awaited(a), 0);

export function findArrival(state: ArrivalsState, id: string): Arrival {
  const a = state.items.find((x) => x.id === id);
  if (!a) throw new FamilyNotFoundError(`Annonce introuvable : ${id}`);
  return a;
}

const replace = (state: ArrivalsState, a: Arrival): ArrivalsState => ({ ...state, items: state.items.map((x) => (x.id === a.id ? a : x)) });

export function announce(state: ArrivalsState, input: ArrivalInput, author: FamilyAuthor, now: string): { state: ArrivalsState; arrival: Arrival } {
  const from = input.from.replace(/\s+/g, " ").trim().slice(0, ARRIVAL_LIMITS.placeChars);
  if (!from) throw new FamilyValidationError("Dites d'où viennent ces personnes.");
  if (!Number.isInteger(input.people) || input.people < 1 || input.people > ARRIVAL_LIMITS.people) throw new FamilyValidationError(`Annoncez de 1 à ${ARRIVAL_LIMITS.people} personnes.`);
  if (state.items.length >= ARRIVAL_LIMITS.rows) throw new FamilyValidationError("Le registre des arrivées est plein.");
  const seq = state.seq + 1;
  const arrival: Arrival = {
    id: `AR-${String(seq).padStart(3, "0")}`,
    shelterId: input.shelterId,
    incidentId: input.incidentId,
    ...(input.damageId ? { damageId: input.damageId } : {}),
    from,
    people: input.people,
    received: 0,
    at: now,
    ...author,
  };
  return { state: { items: [arrival, ...state.items], seq }, arrival };
}

/** Une famille de cette annonce est inscrite : il en vient parfois plus que prévu, jamais moins que zéro. */
export function receive(state: ArrivalsState, shelterId: string, id: string, people: number): ArrivalsState {
  const a = findArrival(state, id);
  if (a.shelterId !== shelterId) throw new FamilyNotFoundError(`Annonce introuvable : ${id}`);
  if (awaited(a) === 0) throw new FamilyConflictError("Cette annonce est close : inscrivez la famille sans elle.");
  const { seeded: _seeded, ...rest } = a;
  return replace(state, { ...rest, received: a.received + people });
}

export function closeArrival(state: ArrivalsState, id: string, author: FamilyAuthor, now: string): ArrivalsState {
  const a = findArrival(state, id);
  if (awaited(a) === 0) throw new FamilyConflictError("Cette annonce est déjà close.");
  const { seeded: _seeded, ...rest } = a;
  return replace(state, { ...rest, closed: { at: now, ...author } });
}

/** Relit un registre enregistré ; ce qui n'a pas la forme d'une annonce est laissé de côté. */
export function restoreArrivals(raw: unknown): ArrivalsState {
  const r = raw as Partial<ArrivalsState> | null | undefined;
  const items = (Array.isArray(r?.items) ? r.items : []).filter(
    (a): a is Arrival => !!a && typeof a.id === "string" && typeof a.shelterId === "string" && typeof a.incidentId === "string" && typeof a.from === "string" && Number.isInteger(a.people) && Number.isInteger(a.received) && typeof a.at === "string",
  );
  const top = Math.max(0, ...items.map((a) => Number(a.id.replace(/\D/g, "")) || 0));
  return { items, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
