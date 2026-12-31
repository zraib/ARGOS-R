// ============================================================================
// IRIS — les familles d'un abri (réponse 73, ADR 0051)
//
// « Par famille : nom du chef de famille, nombre de personnes, besoins
// particuliers. » Une famille arrive, se modifie, part. Une famille qui part
// vers un autre abri y est annoncée : elle n'entre dans son compte qu'une fois
// reçue, et on sait toujours où elle est.
//
// Domaine pur : ni NestJS, ni HTTP, ni horloge.
// ============================================================================

/** Ce qui demande une attention particulière dans une famille, dans l'ordre de l'écran. */
export const FAMILY_NEEDS = ["infant", "pregnancy", "reduced_mobility", "treatment", "elderly", "minor_alone", "psychological"] as const;
export type FamilyNeed = (typeof FAMILY_NEEDS)[number];

/** Où va une famille qui quitte l'abri. */
export const DEPARTURES = ["home", "relatives", "shelter", "hospital", "other"] as const;
export type Departure = (typeof DEPARTURES)[number];

export const FAMILY_LIMITS = { headChars: 80, people: 40, noteChars: 300, rows: 50_000 } as const;

export interface Household {
  /** « FA-<n> », attribué par le serveur. */
  id: string;
  shelterId: string;
  /** Le chef de famille : le nom qui retrouve la famille. */
  head: string;
  people: number;
  needs: FamilyNeed[];
  note?: string;
  /** ISO 8601. */
  arrivedAt: string;
  updatedAt: string;
  /** L'abri d'où elle vient, si elle y était inscrite. */
  fromId?: string;
  left?: {
    at: string;
    to: Departure;
    /** L'abri de destination, si c'en est un. */
    shelterId?: string;
    /** En clair : une adresse, un hôpital, un lieu. */
    place?: string;
    /** La fiche ouverte à l'arrivée dans l'abri de destination. */
    receivedAs?: string;
    by: string;
    byName: string;
  };
  by: string;
  byName: string;
  seeded?: boolean;
}

export interface HouseholdsState {
  items: Household[];
  seq: number;
}

export interface FamilyAuthor {
  by: string;
  byName: string;
}

export interface HouseholdInput {
  head: string;
  people: number;
  needs?: readonly string[];
  note?: string;
}

export class FamilyValidationError extends Error {}
/** Le geste ne correspond plus à l'état : déjà partie, déjà reçue. */
export class FamilyConflictError extends Error {}
export class FamilyNotFoundError extends Error {}

export function emptyHouseholds(): HouseholdsState {
  return { items: [], seq: 0 };
}

const line = (v: string | undefined, max: number) => v?.replace(/\s+/g, " ").trim().slice(0, max) || undefined;

function people(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > FAMILY_LIMITS.people) throw new FamilyValidationError(`Une famille compte de 1 à ${FAMILY_LIMITS.people} personnes. Au-delà, inscrivez-en plusieurs.`);
  return n;
}

function head(name: string): string {
  const h = line(name, FAMILY_LIMITS.headChars);
  if (!h || h.length < 2) throw new FamilyValidationError("Écrivez le nom du chef de famille.");
  return h;
}

const needsOf = (v: readonly string[] | undefined): FamilyNeed[] => FAMILY_NEEDS.filter((n) => v?.includes(n));

export const present = (h: Household): boolean => !h.left;

/** Les familles présentes d'un abri, de la plus récemment arrivée à la plus ancienne. */
export function familiesOf(state: HouseholdsState, shelterId: string): Household[] {
  return state.items.filter((h) => h.shelterId === shelterId).sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt) || b.id.localeCompare(a.id));
}

/** Les personnes inscrites, présentes dans l'abri. */
export function registeredIn(state: HouseholdsState, shelterId: string): number {
  return state.items.reduce((n, h) => (h.shelterId === shelterId && present(h) ? n + h.people : n), 0);
}

/** Parties vers cet abri, pas encore reçues. */
export function announcedTo(state: HouseholdsState, shelterId: string): Household[] {
  return state.items.filter((h) => h.left?.shelterId === shelterId && !h.left.receivedAs);
}

export function find(state: HouseholdsState, shelterId: string, id: string): Household {
  const h = state.items.find((x) => x.id === id && x.shelterId === shelterId);
  if (!h) throw new FamilyNotFoundError(`Famille introuvable : ${id}`);
  return h;
}

const replace = (state: HouseholdsState, ...rows: Household[]): HouseholdsState => ({
  ...state,
  items: state.items.map((h) => rows.find((r) => r.id === h.id) ?? h),
});

/** Inscrit une famille ; `fromId` : la fiche de l'abri qu'elle a quitté pour celui-ci. */
export function register(state: HouseholdsState, shelterId: string, input: HouseholdInput, fromId: string | undefined, author: FamilyAuthor, now: string): { state: HouseholdsState; family: Household } {
  const previous = fromId ? announcedTo(state, shelterId).find((h) => h.id === fromId) : undefined;
  if (fromId && !previous) throw new FamilyConflictError("Cette famille n'est plus annoncée ici : elle a déjà été reçue.");
  if (state.items.length >= FAMILY_LIMITS.rows) throw new FamilyValidationError("Le registre des familles est plein.");
  const seq = state.seq + 1;
  const note = line(input.note, FAMILY_LIMITS.noteChars);
  const family: Household = {
    id: `FA-${String(seq).padStart(4, "0")}`,
    shelterId,
    head: head(input.head),
    people: people(input.people),
    needs: needsOf(input.needs),
    ...(note ? { note } : {}),
    ...(previous ? { fromId: previous.id } : {}),
    arrivedAt: now,
    updatedAt: now,
    ...author,
  };
  const after = previous ? replace(state, { ...previous, left: { ...previous.left!, receivedAs: family.id } }) : state;
  return { state: { items: [family, ...after.items], seq }, family };
}

/** Corrige une fiche : seuls les champs donnés changent, une remarque vide s'efface. */
export function change(state: HouseholdsState, h: Household, input: Partial<HouseholdInput>, now: string): { state: HouseholdsState; family: Household } {
  if (h.left) throw new FamilyConflictError("Cette famille a quitté l'abri : sa fiche ne se modifie plus.");
  const { note: kept, seeded: _seeded, ...rest } = h;
  const note = input.note === undefined ? kept : line(input.note, FAMILY_LIMITS.noteChars);
  const family: Household = {
    ...rest,
    ...(input.head === undefined ? {} : { head: head(input.head) }),
    ...(input.people === undefined ? {} : { people: people(input.people) }),
    ...(input.needs === undefined ? {} : { needs: needsOf(input.needs) }),
    ...(note ? { note } : {}),
    updatedAt: now,
  };
  return { state: replace(state, family), family };
}

export function depart(
  state: HouseholdsState,
  h: Household,
  input: { to: string; shelterId?: string; place?: string },
  author: FamilyAuthor,
  now: string,
): { state: HouseholdsState; family: Household } {
  if (h.left) throw new FamilyConflictError("Cette famille a déjà quitté l'abri.");
  if (!DEPARTURES.includes(input.to as Departure)) throw new FamilyValidationError("Dites où va la famille.");
  const to = input.to as Departure;
  if (to === "shelter" && !input.shelterId) throw new FamilyValidationError("Choisissez l'abri qui la reçoit.");
  if (to === "shelter" && input.shelterId === h.shelterId) throw new FamilyValidationError("Elle est déjà dans cet abri.");
  const place = line(input.place, FAMILY_LIMITS.noteChars);
  if ((to === "hospital" || to === "other") && !place) throw new FamilyValidationError("Écrivez où elle va : sans cela, un proche ne la retrouverait pas.");
  const { seeded: _seeded, ...rest } = h;
  const family: Household = {
    ...rest,
    updatedAt: now,
    left: { at: now, to, ...(to === "shelter" ? { shelterId: input.shelterId } : {}), ...(place ? { place } : {}), ...author },
  };
  return { state: replace(state, family), family };
}

/** Relit un registre enregistré ; ce qui n'a pas la forme d'une famille est laissé de côté. */
export function restoreHouseholds(raw: unknown): HouseholdsState {
  const r = raw as Partial<HouseholdsState> | null | undefined;
  const items = (Array.isArray(r?.items) ? r.items : [])
    .filter((h): h is Household => !!h && typeof h.id === "string" && typeof h.shelterId === "string" && typeof h.head === "string" && Number.isInteger(h.people) && typeof h.arrivedAt === "string")
    .map((h) => ({ ...h, needs: needsOf(h.needs) }));
  const top = Math.max(0, ...items.map((h) => Number(h.id.replace(/\D/g, "")) || 0));
  return { items, seq: Math.max(top, typeof r?.seq === "number" ? r.seq : 0) };
}
