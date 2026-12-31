// ============================================================================
// IRIS — personnes et véhicules nommés de chaque entité de la station (domaine pur)
//
// Une ENTITÉ (unité, hôpital, abri, site mortuaire) déclare un effectif (un
// nombre). Elle tient aussi :
//   - sa LISTE NOMINATIVE : une fiche par personne (matricule, grade, nom,
//     catégorie, fonction, spécialité, compétences, téléphone, disponibilité) ;
//   - son PARC DE VÉHICULES : une fiche par véhicule (immatriculation,
//     catégorie, modèle, état).
//
// Un matricule et une immatriculation sont uniques dans la station (sans
// tenir compte de la casse) : la même personne ou le même véhicule ne figure
// pas dans deux entités. Une mutation (personne) ou une réaffectation
// (véhicule) change l'entité de la fiche, dans la même nature d'entité (un
// infirmier passe d'un hôpital à un autre ; renforcer un abri, c'est
// l'engager, pas le muter), et s'inscrit à son historique.
//
// ENGAGEMENT. Une fiche peut être engagée sur un incident (ADR 0032) : elle
// porte alors l'engagement (incident, depuis quand, par qui), sa
// disponibilité est « déployé » (personne) ou « engagé » (véhicule), et elle
// ne se change, ne se mute ni ne se retire tant qu'elle n'a pas été libérée —
// sinon le registre dirait une chose et la liste des engagements une autre.
//
// Chaque fiche garde ses 30 derniers gestes (inscrite, modifiée, disponibilité
// ou état changé, mutée, engagée, libérée), avec l'auteur et l'heure du
// serveur ; le premier geste (l'inscription) est toujours gardé.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

/** Les natures d'entité qui tiennent des personnes et des véhicules. */
export const HOLDER_KINDS = ["unit", "hospital", "field_hospital", "shelter", "morgue"] as const;
export type HolderKind = (typeof HOLDER_KINDS)[number];

export const MEMBER_STATUSES = ["available", "deployed", "rest", "unavailable"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

/**
 * Catégorie d'une personne, la même dans toute la station pour que la
 * recherche du personnel compare un hôpital et une unité :
 *   medical      médecin (urgentiste, anesthésiste, chirurgien…)
 *   paramedical  infirmier, technicien, sage-femme, ambulancier…
 *   rescue       sauveteur, sapeur, secouriste
 *   command      encadrement, commandement, chef d'abri ou de site
 *   technical    génie, transmissions, NRBC, maintenance
 *   logistics    ravitaillement, transport, magasin
 *   forensic     médecine légale, identification
 *   social       accompagnement social et psychologique
 *   support      administration, accueil, sécurité, entretien
 */
export const PERSON_CATEGORIES = ["medical", "paramedical", "rescue", "command", "technical", "logistics", "forensic", "social", "support"] as const;
export type PersonCategory = (typeof PERSON_CATEGORIES)[number];

/** Catégorie d'une personne inscrite sans en préciser une : la plus courante de son entité. */
export const DEFAULT_CATEGORY: Record<HolderKind, PersonCategory> = {
  unit: "rescue",
  hospital: "paramedical",
  field_hospital: "paramedical",
  shelter: "support",
  morgue: "forensic",
};

export const VEHICLE_KINDS = ["light", "truck", "ambulance", "medical", "engineering", "tanker", "bus", "boat", "helicopter", "other"] as const;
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
  /** Téléphone. */
  phoneChars: 20,
  /** Compétences d'une personne, au plus. */
  skills: 12,
  /** Longueur d'une compétence. */
  skillChars: 40,
  /** Gestes gardés par fiche (le premier, l'inscription, est toujours gardé). */
  history: 30,
  /** Fiches d'une même nature dans une entité, au plus. */
  perHolder: 2_000,
} as const;

/** L'auteur d'un geste : son matricule et son nom affiché. */
export interface RosterActor {
  username: string;
  name: string;
}

/** Un geste sur une fiche. */
export interface RosterEvent {
  kind: "added" | "changed" | "status" | "transferred" | "engaged" | "released";
  at: string;
  by: string;
  byName: string;
  /** `status`, `released` : la disponibilité ou l'état d'avant et d'après. */
  from?: string;
  to?: string;
  /** `transferred` : les noms des entités de départ et d'arrivée. */
  fromName?: string;
  toName?: string;
  /** `changed` : les champs modifiés. */
  fields?: string[];
  /** `engaged`, `released` : l'incident. */
  incidentId?: string;
  incidentLabel?: string;
}

/** L'engagement en cours d'une fiche sur un incident. */
export interface CardEngagement {
  /** `AF-n` : l'engagement tenu par le registre des engagements. */
  engagementId: string;
  incidentId: string;
  incidentLabel: string;
  /** Mission confiée, en clair (« Renfort PMA », « Équipe de déblaiement »). */
  mission: string;
  since: string;
  by: string;
  byName: string;
}

interface Card {
  holderKind: HolderKind;
  holderId: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  history: RosterEvent[];
  /** Engagement en cours ; `null` quand la fiche est libre. */
  engagement: CardEngagement | null;
  /** Fiche de démonstration (`SEED_DEMO_DATA`). */
  seeded?: boolean;
}

/**
 * Une fiche telle qu'un lecteur la lit : l'incident d'un engagement (en cours
 * ou passé) qu'il ne voit pas se tait sous `elsewhere`, sans identifiant ni
 * mission. La fiche reste lisible : on sait que la personne est prise.
 */
export function maskCard<C extends Pick<Card, "engagement" | "history">>(card: C, sees: (incidentId: string) => boolean, elsewhere: string): C {
  const hidden = (id: string | undefined) => !!id && !sees(id);
  const engagement = card.engagement && hidden(card.engagement.incidentId) ? { ...card.engagement, incidentId: "", incidentLabel: elsewhere, mission: "" } : card.engagement;
  const history = card.history.some((e) => hidden(e.incidentId))
    ? card.history.map((e) => (hidden(e.incidentId) ? { ...e, incidentId: "", incidentLabel: elsewhere } : e))
    : card.history;
  return engagement === card.engagement && history === card.history ? card : { ...card, engagement, history };
}

/** Une personne de la liste nominative. */
export interface Member extends Card {
  /** `PE-n`. */
  id: string;
  matricule: string;
  grade: string;
  nom: string;
  category: PersonCategory;
  fonction: string;
  spec: string;
  /** Compétences et qualifications (« PSE2 », « Permis PL », « Anglais »…), sans doublon. */
  skills: string[];
  phone: string;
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
  /** Version du jeu de démonstration déjà semé (0 : jamais). */
  demoVersion: number;
}

export const emptyRosterState = (): RosterState => ({ members: [], vehicles: [], memberSeq: 0, vehicleSeq: 0, demoVersion: 0 });

/** Saisie refusée (400). */
export class RosterValidationError extends Error {}
/** Entité ou fiche inconnue (404). */
export class RosterNotFoundError extends Error {}
/** Matricule ou immatriculation déjà pris, entité pleine, fiche engagée (409). */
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

/** Compétences : liste de textes, nettoyés, sans doublon (casse ignorée), dans l'ordre donné. */
function skillsOf(input: unknown): string[] | undefined {
  if (input === undefined) return undefined;
  if (input === null) return [];
  if (!Array.isArray(input)) throw new RosterValidationError("Compétences : liste attendue.");
  const out: string[] = [];
  for (const raw of input) {
    const v = text(raw, ROSTER_LIMITS.skillChars, "Compétence");
    if (!v || out.some((s) => key(s) === key(v))) continue;
    out.push(v);
  }
  if (out.length > ROSTER_LIMITS.skills) throw new RosterValidationError(`Compétences : ${ROSTER_LIMITS.skills} au plus.`);
  return out;
}

/** Téléphone : chiffres, espaces, « + », « . », « - », parenthèses. */
function phoneOf(input: unknown): string | undefined {
  const v = text(input, ROSTER_LIMITS.phoneChars, "Téléphone");
  if (v && !/^[0-9+().\- ]+$/.test(v)) throw new RosterValidationError("Téléphone : chiffres, espaces, « + », « . », « - » et parenthèses seulement.");
  return v;
}

/** Ce que l'écran envoie pour une personne. */
export interface MemberInput {
  matricule?: unknown;
  grade?: unknown;
  nom?: unknown;
  category?: unknown;
  fonction?: unknown;
  spec?: unknown;
  skills?: unknown;
  phone?: unknown;
  status?: unknown;
  note?: unknown;
  /** Modification seulement : l'entité (de même nature) où la personne est mutée. */
  holderId?: unknown;
}

/** Les champs d'une personne, relus ; absents : inchangés (modification). */
export interface MemberFields {
  matricule?: string;
  grade?: string;
  nom?: string;
  category?: PersonCategory;
  fonction?: string;
  spec?: string;
  skills?: string[];
  phone?: string;
  status?: MemberStatus;
  note?: string;
  holderId?: string;
}

function dropUndefined<T extends object>(out: T): T {
  for (const k of Object.keys(out) as (keyof T)[]) if (out[k] === undefined) delete out[k];
  return out;
}

export function readMemberInput(input: MemberInput): MemberFields {
  const out = dropUndefined<MemberFields>({
    matricule: text(input.matricule, ROSTER_LIMITS.idChars, "Matricule"),
    grade: text(input.grade, ROSTER_LIMITS.gradeChars, "Grade"),
    nom: text(input.nom, ROSTER_LIMITS.textChars, "Nom"),
    category: oneOf(input.category, PERSON_CATEGORIES, "Catégorie"),
    fonction: text(input.fonction, ROSTER_LIMITS.textChars, "Fonction"),
    spec: text(input.spec, ROSTER_LIMITS.textChars, "Spécialité"),
    skills: skillsOf(input.skills),
    phone: phoneOf(input.phone),
    status: oneOf(input.status, MEMBER_STATUSES, "Disponibilité"),
    note: text(input.note, ROSTER_LIMITS.noteChars, "Observation"),
    holderId: text(input.holderId, 40, "Entité"),
  });
  // Une entité vide ne mute personne.
  if (out.holderId === "") delete out.holderId;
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
  /** Modification seulement : l'entité (de même nature) où le véhicule est réaffecté. */
  holderId?: unknown;
}

export interface VehicleFields {
  plate?: string;
  kind?: VehicleKind;
  model?: string;
  status?: VehicleStatus;
  note?: string;
  holderId?: string;
}

export function readVehicleInput(input: VehicleInput): VehicleFields {
  const out = dropUndefined<VehicleFields>({
    plate: text(input.plate, ROSTER_LIMITS.idChars, "Immatriculation"),
    kind: oneOf(input.kind, VEHICLE_KINDS, "Catégorie"),
    model: text(input.model, ROSTER_LIMITS.textChars, "Modèle"),
    status: oneOf(input.status, VEHICLE_STATUSES, "État"),
    note: text(input.note, ROSTER_LIMITS.noteChars, "Observation"),
    holderId: text(input.holderId, 40, "Entité"),
  });
  if (out.holderId === "") delete out.holderId;
  if (out.plate !== undefined) out.plate = out.plate.toUpperCase();
  return out;
}

// --- gestes -------------------------------------------------------------------

/** Ce que le cas d'usage a résolu pour un geste : l'heure, l'auteur, les noms d'entités. */
export interface RosterContext {
  at: string;
  actor: RosterActor;
  /** Le nom d'une entité de la station, ou `undefined` si elle n'existe pas. */
  holderName(kind: HolderKind, id: string): string | undefined;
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
const MEMBER_FIELDS = ["matricule", "grade", "nom", "category", "fonction", "spec", "skills", "phone", "note"] as const;
const VEHICLE_FIELDS = ["plate", "kind", "model", "note"] as const;

const same = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b);

/** Une fiche engagée ne change ni de disponibilité, ni d'entité, et ne se retire pas. */
function refuseWhileEngaged(card: Card, what: string, gesture: string): void {
  if (card.engagement) {
    throw new RosterConflictError(`${what} est engagé${what.startsWith("La") ? "e" : ""} sur ${card.engagement.incidentLabel} : libérez l'engagement avant de ${gesture}.`);
  }
}

/**
 * Applique une modification à une fiche : les champs ordinaires (un geste
 * « modifiée » qui les nomme), la disponibilité ou l'état (un geste à part),
 * la mutation (un geste à part, qui nomme les deux entités). Rien de changé :
 * la fiche est rendue telle quelle, sans geste.
 */
function applyChange<C extends Card & { status: string }>(
  card: C,
  fields: Partial<Record<string, unknown>>,
  plain: readonly string[],
  ctx: RosterContext,
  what: string,
): C {
  const record = card as unknown as Record<string, unknown>;
  const changed = plain.filter((f) => fields[f] !== undefined && !same(fields[f], record[f]));
  let history = card.history;
  const next = { ...card } as unknown as Record<string, unknown>;
  if (changed.length > 0) {
    for (const f of changed) next[f] = fields[f];
    history = withEvent(history, stamp(ctx, "changed", { fields: changed }));
  }
  if (fields.status !== undefined && fields.status !== card.status) {
    refuseWhileEngaged(card, what, "changer sa disponibilité");
    next.status = fields.status;
    history = withEvent(history, stamp(ctx, "status", { from: card.status, to: fields.status as string }));
  }
  if (fields.holderId !== undefined && fields.holderId !== card.holderId) {
    refuseWhileEngaged(card, what, "la muter");
    const toName = ctx.holderName(card.holderKind, fields.holderId as string);
    if (toName === undefined) throw new RosterNotFoundError(`Entité ${String(fields.holderId)} inconnue.`);
    next.holderId = fields.holderId;
    history = withEvent(history, stamp(ctx, "transferred", { fromName: ctx.holderName(card.holderKind, card.holderId) ?? card.holderId, toName }));
  }
  if (history === card.history) return card;
  return { ...(next as C), history, updatedAt: ctx.at };
}

const sameHolder = (c: Card, kind: HolderKind, id: string) => c.holderKind === kind && c.holderId === id;

function checkRoom(count: number, what: string): void {
  if (count >= ROSTER_LIMITS.perHolder) throw new RosterConflictError(`L'entité tient déjà ${ROSTER_LIMITS.perHolder} ${what}.`);
}

/** Inscrit une personne dans une entité. Matricule et nom requis ; disponible par défaut. */
export function addMember(
  state: RosterState,
  holderKind: HolderKind,
  holderId: string,
  fields: MemberFields,
  ctx: RosterContext,
): { state: RosterState; member: Member } {
  if (!fields.matricule) throw new RosterValidationError("Le matricule est requis.");
  if (!fields.nom) throw new RosterValidationError("Le nom est requis.");
  if (state.members.some((m) => key(m.matricule) === key(fields.matricule!))) {
    throw new RosterConflictError(`Le matricule ${fields.matricule} figure déjà dans la liste nominative.`);
  }
  checkRoom(state.members.filter((m) => sameHolder(m, holderKind, holderId)).length, "personnes");
  const seq = state.memberSeq + 1;
  const member: Member = {
    id: `PE-${seq}`,
    holderKind,
    holderId,
    matricule: fields.matricule,
    grade: fields.grade ?? "",
    nom: fields.nom,
    category: fields.category ?? DEFAULT_CATEGORY[holderKind],
    fonction: fields.fonction ?? "",
    spec: fields.spec ?? "",
    skills: fields.skills ?? [],
    phone: fields.phone ?? "",
    status: fields.status ?? "available",
    note: fields.note ?? "",
    createdAt: ctx.at,
    updatedAt: ctx.at,
    history: [stamp(ctx, "added")],
    engagement: null,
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
  if (fields.holderId !== undefined && fields.holderId !== current.holderId) {
    checkRoom(state.members.filter((m) => sameHolder(m, current.holderKind, fields.holderId!)).length, "personnes");
  }
  const member = applyChange(current, fields as Record<string, unknown>, MEMBER_FIELDS, ctx, "La personne");
  if (member === current) return { state, member };
  const members = [...state.members];
  members[index] = member;
  return { state: { ...state, members }, member };
}

export function removeMember(state: RosterState, memberId: string): { state: RosterState; member: Member } {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) throw new RosterNotFoundError(`Personne ${memberId} introuvable.`);
  refuseWhileEngaged(member, "La personne", "la retirer");
  return { state: { ...state, members: state.members.filter((m) => m.id !== memberId) }, member };
}

/** Inscrit un véhicule dans le parc d'une entité. Immatriculation et catégorie requises ; disponible par défaut. */
export function addVehicle(
  state: RosterState,
  holderKind: HolderKind,
  holderId: string,
  fields: VehicleFields,
  ctx: RosterContext,
): { state: RosterState; vehicle: Vehicle } {
  if (!fields.plate) throw new RosterValidationError("L'immatriculation est requise.");
  if (!fields.kind) throw new RosterValidationError("La catégorie est requise.");
  if (state.vehicles.some((v) => key(v.plate) === key(fields.plate!))) {
    throw new RosterConflictError(`L'immatriculation ${fields.plate} figure déjà dans un parc.`);
  }
  checkRoom(state.vehicles.filter((v) => sameHolder(v, holderKind, holderId)).length, "véhicules");
  const seq = state.vehicleSeq + 1;
  const vehicle: Vehicle = {
    id: `VH-${seq}`,
    holderKind,
    holderId,
    plate: fields.plate,
    kind: fields.kind,
    model: fields.model ?? "",
    status: fields.status ?? "available",
    note: fields.note ?? "",
    createdAt: ctx.at,
    updatedAt: ctx.at,
    history: [stamp(ctx, "added")],
    engagement: null,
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
  if (fields.holderId !== undefined && fields.holderId !== current.holderId) {
    checkRoom(state.vehicles.filter((v) => sameHolder(v, current.holderKind, fields.holderId!)).length, "véhicules");
  }
  const vehicle = applyChange(current, fields as Record<string, unknown>, VEHICLE_FIELDS, ctx, "Le véhicule");
  if (vehicle === current) return { state, vehicle };
  const vehicles = [...state.vehicles];
  vehicles[index] = vehicle;
  return { state: { ...state, vehicles }, vehicle };
}

export function removeVehicle(state: RosterState, vehicleId: string): { state: RosterState; vehicle: Vehicle } {
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) throw new RosterNotFoundError(`Véhicule ${vehicleId} introuvable.`);
  refuseWhileEngaged(vehicle, "Le véhicule", "le retirer");
  return { state: { ...state, vehicles: state.vehicles.filter((v) => v.id !== vehicleId) }, vehicle };
}

// --- engagement ------------------------------------------------------------------

/** Ce qu'on engage : une personne ou un véhicule. */
export type CardRef = { kind: "person" | "vehicle"; id: string };

/** La disponibilité telle qu'on la dit : un refus ne montre pas le code interne. */
const MEMBER_WORDS: Record<MemberStatus, string> = { available: "disponible", deployed: "engagé", rest: "au repos", unavailable: "indisponible" };
const VEHICLE_WORDS: Record<VehicleStatus, string> = { available: "disponible", engaged: "engagé", maintenance: "en entretien", out_of_service: "hors service" };

/** L'état d'une fiche vu par le registre des engagements : peut-elle partir ? */
export function engageable(state: RosterState, ref: CardRef): { ok: true } | { ok: false; reason: string; missing?: boolean } {
  if (ref.kind === "person") {
    const m = state.members.find((x) => x.id === ref.id);
    if (!m) return { ok: false, reason: `Personne ${ref.id} introuvable.`, missing: true };
    if (m.engagement) return { ok: false, reason: `${m.nom} est déjà engagé(e) sur ${m.engagement.incidentLabel}.` };
    if (m.status !== "available") return { ok: false, reason: `${m.nom} n'est pas disponible (${MEMBER_WORDS[m.status]}).` };
    return { ok: true };
  }
  const v = state.vehicles.find((x) => x.id === ref.id);
  if (!v) return { ok: false, reason: `Véhicule ${ref.id} introuvable.`, missing: true };
  if (v.engagement) return { ok: false, reason: `Le véhicule ${v.plate} est déjà engagé sur ${v.engagement.incidentLabel}.` };
  if (v.status !== "available") return { ok: false, reason: `Le véhicule ${v.plate} n'est pas disponible (${VEHICLE_WORDS[v.status]}).` };
  return { ok: true };
}

/**
 * Engage des fiches : chacune doit pouvoir partir, sinon RIEN ne change (une
 * équipe part entière ou ne part pas). Disponibilité « déployé », état
 * « engagé », et l'engagement inscrit à l'historique.
 */
export function engageCards(
  state: RosterState,
  refs: readonly (CardRef & { engagement: CardEngagement })[],
  ctx: RosterContext,
): RosterState {
  for (const ref of refs) {
    const check = engageable(state, ref);
    if (!check.ok) throw check.missing ? new RosterNotFoundError(check.reason) : new RosterConflictError(check.reason);
  }
  const persons = new Map(refs.filter((r) => r.kind === "person").map((r) => [r.id, r.engagement]));
  const cars = new Map(refs.filter((r) => r.kind === "vehicle").map((r) => [r.id, r.engagement]));
  const event = (e: CardEngagement, from: string, to: string) => stamp(ctx, "engaged", { from, to, incidentId: e.incidentId, incidentLabel: e.incidentLabel });
  return {
    ...state,
    members: state.members.map((m) => {
      const e = persons.get(m.id);
      return e ? { ...m, status: "deployed", engagement: e, updatedAt: ctx.at, history: withEvent(m.history, event(e, m.status, "deployed")) } : m;
    }),
    vehicles: state.vehicles.map((v) => {
      const e = cars.get(v.id);
      return e ? { ...v, status: "engaged", engagement: e, updatedAt: ctx.at, history: withEvent(v.history, event(e, v.status, "engaged")) } : v;
    }),
  };
}

/** Disponibilité d'une personne au retour : disponible, ou au repos après une longue mission. */
export const RETURN_PERSON = ["available", "rest"] as const satisfies readonly MemberStatus[];
/** État d'un véhicule au retour : disponible, ou en maintenance. */
export const RETURN_VEHICLE = ["available", "maintenance"] as const satisfies readonly VehicleStatus[];

/**
 * Libère une fiche de l'engagement `engagementId`. Une fiche qui ne le porte
 * plus (retirée, déjà libérée) est laissée telle quelle : la libération reste
 * possible côté registre des engagements.
 */
export function releaseCard(state: RosterState, ref: CardRef, engagementId: string, back: string, ctx: RosterContext): RosterState {
  const event = (e: CardEngagement, from: string) => stamp(ctx, "released", { from, to: back, incidentId: e.incidentId, incidentLabel: e.incidentLabel });
  if (ref.kind === "person") {
    if (!(RETURN_PERSON as readonly string[]).includes(back)) throw new RosterValidationError(`Retour : ${RETURN_PERSON.join(", ")}.`);
    return {
      ...state,
      members: state.members.map((m) =>
        m.id === ref.id && m.engagement?.engagementId === engagementId
          ? { ...m, status: back as MemberStatus, engagement: null, updatedAt: ctx.at, history: withEvent(m.history, event(m.engagement, m.status)) }
          : m,
      ),
    };
  }
  if (!(RETURN_VEHICLE as readonly string[]).includes(back)) throw new RosterValidationError(`Retour : ${RETURN_VEHICLE.join(", ")}.`);
  return {
    ...state,
    vehicles: state.vehicles.map((v) =>
      v.id === ref.id && v.engagement?.engagementId === engagementId
        ? { ...v, status: back as VehicleStatus, engagement: null, updatedAt: ctx.at, history: withEvent(v.history, event(v.engagement, v.status)) }
        : v,
    ),
  };
}

/**
 * Inscrit sur une fiche déjà en mission l'engagement qui l'y tient (jeu de
 * démonstration : la disponibilité a été posée avant que le registre des
 * engagements n'existe). Ni disponibilité ni historique ne changent.
 */
export function attachEngagement(state: RosterState, ref: CardRef, engagement: CardEngagement): RosterState {
  if (ref.kind === "person") {
    return { ...state, members: state.members.map((m) => (m.id === ref.id && !m.engagement ? { ...m, status: "deployed", engagement } : m)) };
  }
  return { ...state, vehicles: state.vehicles.map((v) => (v.id === ref.id && !v.engagement ? { ...v, status: "engaged", engagement } : v)) };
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

const EVENT_KINDS = ["added", "changed", "status", "transferred", "engaged", "released"] as const;

function restoreEvent(raw: unknown): RosterEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const kind = str(r.kind) as RosterEvent["kind"];
  const at = str(r.at);
  if (!(EVENT_KINDS as readonly string[]).includes(kind) || !at) return null;
  const event: RosterEvent = { kind, at, by: str(r.by), byName: str(r.byName) };
  for (const f of ["from", "to", "fromName", "toName", "incidentId", "incidentLabel"] as const) if (typeof r[f] === "string") event[f] = r[f] as string;
  if (Array.isArray(r.fields)) event.fields = r.fields.filter((x): x is string => typeof x === "string");
  return event;
}

function restoreEngagement(raw: unknown): CardEngagement | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const engagementId = str(r.engagementId);
  const incidentId = str(r.incidentId);
  const since = str(r.since);
  if (!numberOf(engagementId, "AF") || !incidentId || !since) return null;
  return { engagementId, incidentId, incidentLabel: str(r.incidentLabel, incidentId), mission: str(r.mission), since, by: str(r.by), byName: str(r.byName) };
}

function restoreCard(r: Record<string, unknown>): Card | null {
  // Avant l'ADR 0032, seules les unités tenaient des fiches : `unitId`.
  const legacyUnit = str(r.unitId);
  const holderKind = (HOLDER_KINDS as readonly string[]).includes(str(r.holderKind)) ? (r.holderKind as HolderKind) : legacyUnit ? "unit" : null;
  const holderId = str(r.holderId) || legacyUnit;
  const createdAt = str(r.createdAt);
  if (!holderKind || !holderId || !createdAt || Number.isNaN(Date.parse(createdAt))) return null;
  const history = (Array.isArray(r.history) ? r.history : [])
    .map(restoreEvent)
    .filter((e): e is RosterEvent => e !== null)
    .slice(-ROSTER_LIMITS.history);
  return {
    holderKind,
    holderId,
    note: str(r.note),
    createdAt,
    updatedAt: str(r.updatedAt, createdAt),
    history,
    engagement: restoreEngagement(r.engagement),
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
  const category = str(r.category) as PersonCategory;
  let skills: string[] = [];
  try {
    skills = skillsOf(Array.isArray(r.skills) ? r.skills.filter((s) => typeof s === "string").slice(0, ROSTER_LIMITS.skills) : []) ?? [];
  } catch {
    skills = [];
  }
  return {
    id,
    ...card,
    matricule,
    grade: str(r.grade),
    nom,
    category: (PERSON_CATEGORIES as readonly string[]).includes(category) ? category : DEFAULT_CATEGORY[card.holderKind],
    fonction: str(r.fonction),
    spec: str(r.spec),
    skills,
    phone: str(r.phone),
    // Une fiche engagée est déployée : le registre ne dit pas deux choses.
    status: card.engagement ? "deployed" : (MEMBER_STATUSES as readonly string[]).includes(status) ? status : "available",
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
    status: card.engagement ? "engaged" : (VEHICLE_STATUSES as readonly string[]).includes(status) ? status : "available",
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
    // Un état d'avant la version de démonstration a reçu la première (les
    // unités) s'il est né avec la démonstration — ou n'en voulait pas.
    demoVersion: r.demoVersion === undefined ? 1 : int(r.demoVersion),
  };
}
