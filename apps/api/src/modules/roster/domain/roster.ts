// ============================================================================
// IRIS — liste nominative et parc de véhicules des unités (domaine pur)
//
// Chaque unité déclare un effectif (un nombre) ; elle tient désormais aussi :
//   - sa LISTE NOMINATIVE : une fiche par personne (matricule, grade, nom,
//     fonction, spécialité, disponibilité) ;
//   - son PARC DE VÉHICULES : une fiche par véhicule (immatriculation,
//     catégorie, modèle, état).
//
// Un matricule et une immatriculation sont uniques dans la station (sans
// tenir compte de la casse) : la même personne ou le même véhicule ne figure
// pas dans deux unités. Une mutation (personne) ou une réaffectation
// (véhicule) change l'unité de la fiche et s'inscrit à son historique.
//
// Chaque fiche garde ses 30 derniers gestes (inscrite, modifiée, disponibilité
// ou état changé, mutée), avec l'auteur et l'heure du serveur ; le premier
// geste (l'inscription) est toujours gardé.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

export const MEMBER_STATUSES = ["available", "deployed", "rest", "unavailable"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const VEHICLE_KINDS = ["light", "truck", "ambulance", "engineering", "tanker", "other"] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

export const VEHICLE_STATUSES = ["available", "engaged", "maintenance", "out_of_service"] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const ROSTER_LIMITS = {
  /** Matricule d'une personne, immatriculation d'un véhicule. */
  idChars: 20,
  /** Grade. */
  gradeChars: 30,
  /** Nom, fonction, spécialité, modèle. */
  textChars: 80,
  /** Observation libre. */
  noteChars: 200,
  /** Gestes gardés par fiche (le premier, l'inscription, est toujours gardé). */
  history: 30,
  /** Fiches d'une même nature dans une unité, au plus. */
  perUnit: 2_000,
} as const;

/** L'auteur d'un geste : son matricule et son nom affiché. */
export interface RosterActor {
  username: string;
  name: string;
}

/** Un geste sur une fiche. */
export interface RosterEvent {
  kind: "added" | "changed" | "status" | "transferred";
  at: string;
  by: string;
  byName: string;
  /** `status` : la disponibilité ou l'état d'avant et d'après. */
  from?: string;
  to?: string;
  /** `transferred` : les noms des unités de départ et d'arrivée. */
  fromName?: string;
  toName?: string;
  /** `changed` : les champs modifiés. */
  fields?: string[];
}

interface Card {
  unitId: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  history: RosterEvent[];
  /** Fiche de démonstration (`SEED_DEMO_DATA`). */
  seeded?: boolean;
}

/** Une personne de la liste nominative. */
export interface Member extends Card {
  /** `PE-n`. */
  id: string;
  matricule: string;
  grade: string;
  nom: string;
  fonction: string;
  spec: string;
  status: MemberStatus;
}

/** Un véhicule du parc. */
export interface Vehicle extends Card {
  /** `VH-n`. */
  id: string;
  plate: string;
  kind: VehicleKind;
  model: string;
  status: VehicleStatus;
}

export interface RosterState {
  members: Member[];
  vehicles: Vehicle[];
  memberSeq: number;
  vehicleSeq: number;
}

export const emptyRosterState = (): RosterState => ({ members: [], vehicles: [], memberSeq: 0, vehicleSeq: 0 });

/** Saisie refusée (400). */
export class RosterValidationError extends Error {}
/** Unité ou fiche inconnue (404). */
export class RosterNotFoundError extends Error {}
/** Matricule ou immatriculation déjà pris, unité pleine (409). */
export class RosterConflictError extends Error {}

// --- relecture de la saisie ---------------------------------------------------

function text(input: unknown, max: number, label: string): string | undefined {
  if (input === undefined) return undefined;
  if (input === null) return "";
  if (typeof input !== "string") throw new RosterValidationError(`${label} : texte attendu.`);
  const v = input.trim().replace(/\s+/g, " ");
  if (v.length > max) throw new RosterValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function oneOf<T extends string>(input: unknown, values: readonly T[], label: string): T | undefined {
  if (input === undefined) return undefined;
  if (typeof input !== "string" || !(values as readonly string[]).includes(input)) {
    throw new RosterValidationError(`${label} : ${values.join(", ")}.`);
  }
  return input as T;
}

/** Ce que l'écran envoie pour une personne. */
export interface MemberInput {
  matricule?: unknown;
  grade?: unknown;
  nom?: unknown;
  fonction?: unknown;
  spec?: unknown;
  status?: unknown;
  note?: unknown;
  /** Modification seulement : l'unité où la personne est mutée. */
  unitId?: unknown;
}

/** Les champs d'une personne, relus ; absents : inchangés (modification). */
export interface MemberFields {
  matricule?: string;
  grade?: string;
  nom?: string;
  fonction?: string;
  spec?: string;
  status?: MemberStatus;
  note?: string;
  unitId?: string;
}

export function readMemberInput(input: MemberInput): MemberFields {
  const out: MemberFields = {
    matricule: text(input.matricule, ROSTER_LIMITS.idChars, "Matricule"),
    grade: text(input.grade, ROSTER_LIMITS.gradeChars, "Grade"),
    nom: text(input.nom, ROSTER_LIMITS.textChars, "Nom"),
    fonction: text(input.fonction, ROSTER_LIMITS.textChars, "Fonction"),
    spec: text(input.spec, ROSTER_LIMITS.textChars, "Spécialité"),
    status: oneOf(input.status, MEMBER_STATUSES, "Disponibilité"),
    note: text(input.note, ROSTER_LIMITS.noteChars, "Observation"),
    unitId: text(input.unitId, 40, "Unité"),
  };
  for (const k of Object.keys(out) as (keyof MemberFields)[]) if (out[k] === undefined) delete out[k];
  // Une unité vide ne mute personne.
  if (out.unitId === "") delete out.unitId;
  if (out.matricule !== undefined) out.matricule = out.matricule.toUpperCase();
  return out;
}

/** Ce que l'écran envoie pour un véhicule. */
export interface VehicleInput {
  plate?: unknown;
  kind?: unknown;
  model?: unknown;
  status?: unknown;
  note?: unknown;
  /** Modification seulement : l'unité où le véhicule est réaffecté. */
  unitId?: unknown;
}

export interface VehicleFields {
  plate?: string;
  kind?: VehicleKind;
  model?: string;
  status?: VehicleStatus;
  note?: string;
  unitId?: string;
}

export function readVehicleInput(input: VehicleInput): VehicleFields {
  const out: VehicleFields = {
    plate: text(input.plate, ROSTER_LIMITS.idChars, "Immatriculation"),
    kind: oneOf(input.kind, VEHICLE_KINDS, "Catégorie"),
    model: text(input.model, ROSTER_LIMITS.textChars, "Modèle"),
    status: oneOf(input.status, VEHICLE_STATUSES, "État"),
    note: text(input.note, ROSTER_LIMITS.noteChars, "Observation"),
    unitId: text(input.unitId, 40, "Unité"),
  };
  for (const k of Object.keys(out) as (keyof VehicleFields)[]) if (out[k] === undefined) delete out[k];
  if (out.unitId === "") delete out.unitId;
  if (out.plate !== undefined) out.plate = out.plate.toUpperCase();
  return out;
}

// --- gestes -------------------------------------------------------------------

/** Ce que le cas d'usage a résolu pour un geste : l'heure, l'auteur, les noms d'unités. */
export interface RosterContext {
  at: string;
  actor: RosterActor;
  /** Le nom d'une unité de la station, ou `undefined` si elle n'existe pas. */
  unitName(unitId: string): string | undefined;
}

const key = (v: string) => v.toLocaleLowerCase("fr");

function withEvent(history: readonly RosterEvent[], event: RosterEvent): RosterEvent[] {
  const next = [...history, event];
  if (next.length <= ROSTER_LIMITS.history) return next;
  const [first, ...rest] = next;
  return first.kind === "added" ? [first, ...rest.slice(rest.length - (ROSTER_LIMITS.history - 1))] : next.slice(-ROSTER_LIMITS.history);
}

function stamp(ctx: RosterContext, kind: RosterEvent["kind"], extra: Partial<RosterEvent> = {}): RosterEvent {
  return { kind, at: ctx.at, by: ctx.actor.username, byName: ctx.actor.name, ...extra };
}

/** Les champs ordinaires qu'un geste « modifiée » peut toucher. */
const MEMBER_FIELDS = ["matricule", "grade", "nom", "fonction", "spec", "note"] as const;
const VEHICLE_FIELDS = ["plate", "kind", "model", "note"] as const;

/**
 * Applique une modification à une fiche : les champs ordinaires (un geste
 * « modifiée » qui les nomme), la disponibilité ou l'état (un geste à part),
 * la mutation (un geste à part, qui nomme les deux unités). Rien de changé :
 * la fiche est rendue telle quelle, sans geste.
 */
function applyChange<C extends Card & { status: string }>(
  card: C,
  fields: Partial<Record<string, string>>,
  plain: readonly string[],
  ctx: RosterContext,
): C {
  const record = card as unknown as Record<string, string>;
  const changed = plain.filter((f) => fields[f] !== undefined && fields[f] !== record[f]);
  let history = card.history;
  const next = { ...card } as unknown as Record<string, unknown>;
  if (changed.length > 0) {
    for (const f of changed) next[f] = fields[f];
    history = withEvent(history, stamp(ctx, "changed", { fields: changed }));
  }
  if (fields.status !== undefined && fields.status !== card.status) {
    next.status = fields.status;
    history = withEvent(history, stamp(ctx, "status", { from: card.status, to: fields.status }));
  }
  if (fields.unitId !== undefined && fields.unitId !== card.unitId) {
    const toName = ctx.unitName(fields.unitId);
    if (toName === undefined) throw new RosterNotFoundError(`Unité ${fields.unitId} inconnue.`);
    next.unitId = fields.unitId;
    history = withEvent(history, stamp(ctx, "transferred", { fromName: ctx.unitName(card.unitId) ?? card.unitId, toName }));
  }
  if (history === card.history) return card;
  return { ...(next as C), history, updatedAt: ctx.at };
}

function checkRoom(count: number, what: string): void {
  if (count >= ROSTER_LIMITS.perUnit) throw new RosterConflictError(`L'unité tient déjà ${ROSTER_LIMITS.perUnit} ${what}.`);
}

/** Inscrit une personne dans une unité. Matricule et nom requis ; disponible par défaut. */
export function addMember(state: RosterState, unitId: string, fields: MemberFields, ctx: RosterContext): { state: RosterState; member: Member } {
  if (!fields.matricule) throw new RosterValidationError("Le matricule est requis.");
  if (!fields.nom) throw new RosterValidationError("Le nom est requis.");
  if (state.members.some((m) => key(m.matricule) === key(fields.matricule!))) {
    throw new RosterConflictError(`Le matricule ${fields.matricule} figure déjà dans la liste nominative.`);
  }
  checkRoom(state.members.filter((m) => m.unitId === unitId).length, "personnes");
  const seq = state.memberSeq + 1;
  const member: Member = {
    id: `PE-${seq}`,
    unitId,
    matricule: fields.matricule,
    grade: fields.grade ?? "",
    nom: fields.nom,
    fonction: fields.fonction ?? "",
    spec: fields.spec ?? "",
    status: fields.status ?? "available",
    note: fields.note ?? "",
    createdAt: ctx.at,
    updatedAt: ctx.at,
    history: [stamp(ctx, "added")],
  };
  return { state: { ...state, members: [...state.members, member], memberSeq: seq }, member };
}

/** Modifie une personne (champs, disponibilité, mutation). */
export function updateMember(state: RosterState, memberId: string, fields: MemberFields, ctx: RosterContext): { state: RosterState; member: Member } {
  const index = state.members.findIndex((m) => m.id === memberId);
  if (index < 0) throw new RosterNotFoundError(`Personne ${memberId} introuvable.`);
  const current = state.members[index];
  if (fields.matricule === "") throw new RosterValidationError("Le matricule est requis.");
  if (fields.nom === "") throw new RosterValidationError("Le nom est requis.");
  if (fields.matricule !== undefined && state.members.some((m) => m.id !== memberId && key(m.matricule) === key(fields.matricule!))) {
    throw new RosterConflictError(`Le matricule ${fields.matricule} figure déjà dans la liste nominative.`);
  }
  if (fields.unitId !== undefined && fields.unitId !== current.unitId) {
    checkRoom(state.members.filter((m) => m.unitId === fields.unitId).length, "personnes");
  }
  const member = applyChange(current, fields as Record<string, string>, MEMBER_FIELDS, ctx);
  if (member === current) return { state, member };
  const members = [...state.members];
  members[index] = member;
  return { state: { ...state, members }, member };
}

export function removeMember(state: RosterState, memberId: string): { state: RosterState; member: Member } {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) throw new RosterNotFoundError(`Personne ${memberId} introuvable.`);
  return { state: { ...state, members: state.members.filter((m) => m.id !== memberId) }, member };
}

/** Inscrit un véhicule dans le parc d'une unité. Immatriculation et catégorie requises ; disponible par défaut. */
export function addVehicle(state: RosterState, unitId: string, fields: VehicleFields, ctx: RosterContext): { state: RosterState; vehicle: Vehicle } {
  if (!fields.plate) throw new RosterValidationError("L'immatriculation est requise.");
  if (!fields.kind) throw new RosterValidationError("La catégorie est requise.");
  if (state.vehicles.some((v) => key(v.plate) === key(fields.plate!))) {
    throw new RosterConflictError(`L'immatriculation ${fields.plate} figure déjà dans un parc.`);
  }
  checkRoom(state.vehicles.filter((v) => v.unitId === unitId).length, "véhicules");
  const seq = state.vehicleSeq + 1;
  const vehicle: Vehicle = {
    id: `VH-${seq}`,
    unitId,
    plate: fields.plate,
    kind: fields.kind,
    model: fields.model ?? "",
    status: fields.status ?? "available",
    note: fields.note ?? "",
    createdAt: ctx.at,
    updatedAt: ctx.at,
    history: [stamp(ctx, "added")],
  };
  return { state: { ...state, vehicles: [...state.vehicles, vehicle], vehicleSeq: seq }, vehicle };
}

/** Modifie un véhicule (champs, état, réaffectation). */
export function updateVehicle(state: RosterState, vehicleId: string, fields: VehicleFields, ctx: RosterContext): { state: RosterState; vehicle: Vehicle } {
  const index = state.vehicles.findIndex((v) => v.id === vehicleId);
  if (index < 0) throw new RosterNotFoundError(`Véhicule ${vehicleId} introuvable.`);
  const current = state.vehicles[index];
  if (fields.plate === "") throw new RosterValidationError("L'immatriculation est requise.");
  if (fields.plate !== undefined && state.vehicles.some((v) => v.id !== vehicleId && key(v.plate) === key(fields.plate!))) {
    throw new RosterConflictError(`L'immatriculation ${fields.plate} figure déjà dans un parc.`);
  }
  if (fields.unitId !== undefined && fields.unitId !== current.unitId) {
    checkRoom(state.vehicles.filter((v) => v.unitId === fields.unitId).length, "véhicules");
  }
  const vehicle = applyChange(current, fields as Record<string, string>, VEHICLE_FIELDS, ctx);
  if (vehicle === current) return { state, vehicle };
  const vehicles = [...state.vehicles];
  vehicles[index] = vehicle;
  return { state: { ...state, vehicles }, vehicle };
}

export function removeVehicle(state: RosterState, vehicleId: string): { state: RosterState; vehicle: Vehicle } {
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) throw new RosterNotFoundError(`Véhicule ${vehicleId} introuvable.`);
  return { state: { ...state, vehicles: state.vehicles.filter((v) => v.id !== vehicleId) }, vehicle };
}

// --- ordre d'affichage ----------------------------------------------------------

const MEMBER_ORDER: Record<MemberStatus, number> = { deployed: 0, available: 1, rest: 2, unavailable: 3 };
const VEHICLE_ORDER: Record<VehicleStatus, number> = { engaged: 0, available: 1, maintenance: 2, out_of_service: 3 };

/** Par disponibilité (déployés d'abord), puis par nom. */
export function compareMembers(a: Member, b: Member): number {
  return MEMBER_ORDER[a.status] - MEMBER_ORDER[b.status] || a.nom.localeCompare(b.nom, "fr") || a.matricule.localeCompare(b.matricule, "fr");
}

/** Par état (engagés d'abord), puis par immatriculation. */
export function compareVehicles(a: Vehicle, b: Vehicle): number {
  return VEHICLE_ORDER[a.status] - VEHICLE_ORDER[b.status] || a.plate.localeCompare(b.plate, "fr");
}

// --- relecture de l'état enregistré ----------------------------------------------

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const int = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
const numberOf = (id: string, prefix: string): number => {
  const m = new RegExp(`^${prefix}-(\\d+)$`).exec(id);
  return m ? Number(m[1]) : 0;
};

const EVENT_KINDS = ["added", "changed", "status", "transferred"] as const;

function restoreEvent(raw: unknown): RosterEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const kind = str(r.kind) as RosterEvent["kind"];
  const at = str(r.at);
  if (!(EVENT_KINDS as readonly string[]).includes(kind) || !at) return null;
  const event: RosterEvent = { kind, at, by: str(r.by), byName: str(r.byName) };
  for (const f of ["from", "to", "fromName", "toName"] as const) if (typeof r[f] === "string") event[f] = r[f] as string;
  if (Array.isArray(r.fields)) event.fields = r.fields.filter((x): x is string => typeof x === "string");
  return event;
}

function restoreCard(r: Record<string, unknown>): Card | null {
  const unitId = str(r.unitId);
  const createdAt = str(r.createdAt);
  if (!unitId || !createdAt || Number.isNaN(Date.parse(createdAt))) return null;
  const history = (Array.isArray(r.history) ? r.history : [])
    .map(restoreEvent)
    .filter((e): e is RosterEvent => e !== null)
    .slice(-ROSTER_LIMITS.history);
  return {
    unitId,
    note: str(r.note),
    createdAt,
    updatedAt: str(r.updatedAt, createdAt),
    history,
    ...(r.seeded === true ? { seeded: true } : {}),
  };
}

function restoreMember(raw: unknown): Member | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const card = restoreCard(r);
  const matricule = str(r.matricule);
  const nom = str(r.nom);
  if (!numberOf(id, "PE") || !card || !matricule || !nom) return null;
  const status = str(r.status) as MemberStatus;
  return {
    id,
    ...card,
    matricule,
    grade: str(r.grade),
    nom,
    fonction: str(r.fonction),
    spec: str(r.spec),
    status: (MEMBER_STATUSES as readonly string[]).includes(status) ? status : "available",
  };
}

function restoreVehicle(raw: unknown): Vehicle | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const card = restoreCard(r);
  const plate = str(r.plate);
  if (!numberOf(id, "VH") || !card || !plate) return null;
  const kind = str(r.kind) as VehicleKind;
  const status = str(r.status) as VehicleStatus;
  return {
    id,
    ...card,
    plate,
    kind: (VEHICLE_KINDS as readonly string[]).includes(kind) ? kind : "other",
    model: str(r.model),
    status: (VEHICLE_STATUSES as readonly string[]).includes(status) ? status : "available",
  };
}

/** Relit l'état enregistré ; une fiche illisible ou en double est écartée. */
export function restoreRosterState(raw: unknown): RosterState {
  if (!raw || typeof raw !== "object") return emptyRosterState();
  const r = raw as Record<string, unknown>;
  const members: Member[] = [];
  const matricules = new Set<string>();
  for (const m of (Array.isArray(r.members) ? r.members : []).map(restoreMember)) {
    if (!m || matricules.has(key(m.matricule)) || members.some((x) => x.id === m.id)) continue;
    matricules.add(key(m.matricule));
    members.push(m);
  }
  const vehicles: Vehicle[] = [];
  const plates = new Set<string>();
  for (const v of (Array.isArray(r.vehicles) ? r.vehicles : []).map(restoreVehicle)) {
    if (!v || plates.has(key(v.plate)) || vehicles.some((x) => x.id === v.id)) continue;
    plates.add(key(v.plate));
    vehicles.push(v);
  }
  return {
    members,
    vehicles,
    memberSeq: Math.max(int(r.memberSeq), ...members.map((m) => numberOf(m.id, "PE")), 0),
    vehicleSeq: Math.max(int(r.vehicleSeq), ...vehicles.map((v) => numberOf(v.id, "VH")), 0),
  };
}
