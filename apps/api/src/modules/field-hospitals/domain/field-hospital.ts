// ============================================================================
// IRIS — hôpitaux de campagne (domaine pur)
//
// Un hôpital de campagne est une structure de soins DÉPLOYÉE près d'un
// sinistre, rattachée à un établissement du réseau (celui qu'elle soulage et
// vers lequel elle évacue) — ou AUTONOME, déployée seule là où aucun
// établissement n'est à portée (ADR 0034) : son rattachement est alors vide. Il a un nom unique dans la station, un réseau
// (militaire ou civil), une capacité en lits, une occupation, une position et
// un état : opérationnel, en montée en puissance, ou replié.
//
// Règles :
//   - un hôpital de campagne se déploie ouvert (opérationnel ou en montée en
//     puissance), jamais directement replié ;
//   - l'occupation ne dépasse jamais la capacité ;
//   - on ne replie qu'un hôpital vide : les patients sont évacués d'abord ;
//   - un hôpital replié ne se modifie plus ; il peut être rouvert ;
//   - chaque déclaration d'occupation, même inchangée, date la déclaration
//     (`reportedAt`) : « toujours 48 patients » est une information.
//
// Chaque fiche garde ses 30 derniers gestes (déployé, modifié, état changé),
// avec l'auteur et l'heure du serveur ; le premier (le déploiement) est
// toujours gardé. L'occupation n'y figure pas : elle change trop souvent, sa
// dernière déclaration est datée et signée à part.
//
// Depuis l'ADR 0035, une fiche dit aussi ses spécialités (la liste des
// services d'un établissement) et son directeur désigné, un compte de la
// plateforme ; changer l'un ou l'autre est un geste tracé comme les autres.
//
// Depuis l'ADR 0049, une fiche peut dire l'opération qu'elle sert : ses entrées
// trient alors pour elle, et l'hôpital paraît dans sa chaîne de prise en charge.
// L'adaptateur vérifie que l'opération existe et que le compte la voit.
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

import { readSpecialties, type CareSpecialty } from "@/modules/field-hospitals/domain/care-specialties";

/**
 * Le directeur désigné : un compte de la plateforme, retrouvé par son
 * matricule. La même forme que le responsable désigné des autres capacités
 * (`FieldLead`), redite ici pour que le domaine ne dépende de rien.
 */
export interface FieldLead {
  matricule: string;
  nom: string;
  grade?: string;
  at: string;
}

export const FIELD_KINDS = ["mil_field", "civ_field"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const FIELD_STATUSES = ["op", "partial", "closed"] as const;
export type FieldStatus = (typeof FIELD_STATUSES)[number];

export const FIELD_LIMITS = {
  /** Nom de l'hôpital de campagne. */
  nameChars: 80,
  /** Observation libre. */
  noteChars: 300,
  /** Lits d'un hôpital de campagne, au plus. */
  maxBeds: 2_000,
  /** Gestes gardés par fiche (le premier, le déploiement, est toujours gardé). */
  history: 30,
  /** Hôpitaux de campagne tenus par la station (repliés compris), au plus. */
  total: 500,
} as const;

/** L'auteur d'un geste : son matricule et son nom affiché. */
export interface FieldActor {
  username: string;
  name: string;
}

/** Un geste sur une fiche. */
export interface FieldEvent {
  kind: "deployed" | "changed" | "status";
  at: string;
  by: string;
  byName: string;
  /** `status` : l'état d'avant et d'après. */
  from?: FieldStatus;
  to?: FieldStatus;
  /** `changed` : les champs modifiés. */
  fields?: string[];
}

/** Un hôpital de campagne. */
export interface FieldHospitalRecord {
  /** `FH-n`. */
  id: string;
  /** Établissement de rattachement ; vide pour un hôpital de campagne autonome. */
  hid: string;
  nom: string;
  kind: FieldKind;
  /** Lits. */
  cap: number;
  /** Patients présents (dernière déclaration). */
  occ: number;
  statut: FieldStatus;
  /** Position [longitude, latitude]. */
  ll: [number, number];
  note: string;
  /** Spécialités de soins assurées (référentiel des services) ; vide tant qu'aucune n'est déclarée. */
  specialties: CareSpecialty[];
  /** Directeur désigné (ADR 0035) ; absent tant que personne ne l'est. */
  lead?: FieldLead;
  /** L'opération servie (ADR 0049) ; absente d'un hôpital de campagne prépositionné. */
  incidentId?: string;
  deployedAt: string;
  /** Heure du repli, `null` tant qu'il est ouvert. */
  closedAt: string | null;
  /** Dernière déclaration d'occupation : quand, et par qui. */
  reportedAt: string;
  reportedByName: string;
  updatedAt: string;
  history: FieldEvent[];
  /** Fiche de démonstration (`SEED_DEMO_DATA`). */
  seeded?: boolean;
}

export interface FieldState {
  hospitals: FieldHospitalRecord[];
  seq: number;
}

export const emptyFieldState = (): FieldState => ({ hospitals: [], seq: 0 });

/** Le rattachement d'un hôpital de campagne autonome. */
export const STANDALONE = "";

/** Saisie refusée (400). */
export class FieldValidationError extends Error {}
/** Établissement ou hôpital de campagne inconnu (404). */
export class FieldNotFoundError extends Error {}
/** Nom déjà pris, hôpital replié, repli d'un hôpital occupé (409). */
export class FieldConflictError extends Error {}

/** Ce qu'une requête peut porter, avant lecture. */
export interface FieldInput {
  nom?: unknown;
  kind?: unknown;
  cap?: unknown;
  occ?: unknown;
  statut?: unknown;
  ll?: unknown;
  note?: unknown;
  specialties?: unknown;
  /** Directeur désigné, déjà lu par l'adaptateur dans le registre des comptes ; `null` le retire. */
  lead?: FieldLead | null;
  /** Opération servie, déjà vérifiée par l'adaptateur ; une chaîne vide la retire. */
  incidentId?: unknown;
}

/** Les champs lus et nettoyés ; une clé absente n'est pas touchée. */
export type FieldFields = Partial<{
  nom: string;
  kind: FieldKind;
  cap: number;
  occ: number;
  statut: FieldStatus;
  ll: [number, number];
  note: string;
  specialties: CareSpecialty[];
  /** Directeur désigné, déjà lu par l'adaptateur (le domaine ne connaît pas les comptes) ; `null` le retire. */
  lead: FieldLead | null;
  /** Opération servie ; une chaîne vide la retire. */
  incidentId: string;
}>;

/** Le contexte d'un geste : l'heure du serveur et son auteur. */
export interface FieldContext {
  at: string;
  actor: FieldActor;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function text(value: unknown, label: string, max: number, required: boolean): string {
  if (typeof value !== "string") throw new FieldValidationError(`${label} : texte attendu.`);
  const v = clean(value);
  if (required && !v) throw new FieldValidationError(`${label} : obligatoire.`);
  if (v.length > max) throw new FieldValidationError(`${label} : ${max} caractères au plus.`);
  return v;
}

function count(value: unknown, label: string, min: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new FieldValidationError(`${label} : nombre entier attendu.`);
  if (value < min || value > FIELD_LIMITS.maxBeds) throw new FieldValidationError(`${label} : entre ${min} et ${FIELD_LIMITS.maxBeds}.`);
  return value;
}

function position(value: unknown): [number, number] {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((n) => typeof n === "number" && Number.isFinite(n))) {
    throw new FieldValidationError("Position : [longitude, latitude] attendue.");
  }
  const [lon, lat] = value as [number, number];
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new FieldValidationError("Position hors du globe.");
  // Six décimales : une dizaine de centimètres, bien assez pour une carte.
  return [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6];
}

/** Lit et nettoie une saisie ; une clé absente (ou `undefined`) n'est pas touchée. */
export function readFieldInput(input: FieldInput): FieldFields {
  const out: FieldFields = {};
  if (input.nom !== undefined) out.nom = text(input.nom, "Nom", FIELD_LIMITS.nameChars, true);
  if (input.kind !== undefined) {
    if (!FIELD_KINDS.includes(input.kind as FieldKind)) throw new FieldValidationError("Réseau inconnu.");
    out.kind = input.kind as FieldKind;
  }
  if (input.cap !== undefined) out.cap = count(input.cap, "Capacité", 1);
  if (input.occ !== undefined) out.occ = count(input.occ, "Occupation", 0);
  if (input.statut !== undefined) {
    if (!FIELD_STATUSES.includes(input.statut as FieldStatus)) throw new FieldValidationError("État inconnu.");
    out.statut = input.statut as FieldStatus;
  }
  if (input.ll !== undefined) out.ll = position(input.ll);
  if (input.note !== undefined) out.note = text(input.note, "Observation", FIELD_LIMITS.noteChars, false);
  if (input.specialties !== undefined) {
    const list = Array.isArray(input.specialties) ? readSpecialties(input.specialties) : null;
    if (!list) throw new FieldValidationError("Spécialités : valeurs du référentiel des services attendues.");
    out.specialties = list;
  }
  if (input.lead !== undefined) out.lead = input.lead;
  if (input.incidentId !== undefined) out.incidentId = text(input.incidentId, "Opération servie", 40, false);
  return out;
}

const sameName = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;

function nameTaken(state: FieldState, nom: string, except?: string): boolean {
  return state.hospitals.some((h) => h.id !== except && sameName(h.nom, nom));
}

function withEvent(history: FieldEvent[], event: FieldEvent): FieldEvent[] {
  const next = [...history, event];
  if (next.length <= FIELD_LIMITS.history) return next;
  // Le déploiement reste ; les gestes les plus anciens après lui s'en vont.
  return [next[0], ...next.slice(next.length - FIELD_LIMITS.history + 1)];
}

/** Déploie un hôpital de campagne rattaché à l'établissement `hid` — ou autonome si `hid` est vide. */
export function deployFieldHospital(
  state: FieldState,
  hid: string,
  fields: FieldFields,
  ctx: FieldContext & { defaultKind: FieldKind },
): { state: FieldState; hospital: FieldHospitalRecord } {
  if (fields.nom === undefined) throw new FieldValidationError("Nom : obligatoire.");
  if (fields.cap === undefined) throw new FieldValidationError("Capacité : obligatoire.");
  if (fields.ll === undefined) throw new FieldValidationError("Position : obligatoire.");
  const statut = fields.statut ?? "op";
  if (statut === "closed") throw new FieldValidationError("Un hôpital de campagne se déploie ouvert : opérationnel ou en montée en puissance.");
  const occ = fields.occ ?? 0;
  if (occ > fields.cap) throw new FieldValidationError(`Occupation : ${occ} patients pour ${fields.cap} lits.`);
  if (nameTaken(state, fields.nom)) throw new FieldConflictError(`Le nom ${fields.nom} est déjà porté par un hôpital de campagne.`);
  if (state.hospitals.length >= FIELD_LIMITS.total) throw new FieldConflictError(`La station tient déjà ${FIELD_LIMITS.total} hôpitaux de campagne.`);

  const seq = state.seq + 1;
  const hospital: FieldHospitalRecord = {
    id: `FH-${seq}`,
    hid,
    nom: fields.nom,
    kind: fields.kind ?? ctx.defaultKind,
    cap: fields.cap,
    occ,
    statut,
    ll: fields.ll,
    note: fields.note ?? "",
    specialties: fields.specialties ?? [],
    ...(fields.lead ? { lead: fields.lead } : {}),
    ...(fields.incidentId ? { incidentId: fields.incidentId } : {}),
    deployedAt: ctx.at,
    closedAt: null,
    reportedAt: ctx.at,
    reportedByName: ctx.actor.name,
    updatedAt: ctx.at,
    history: [{ kind: "deployed", at: ctx.at, by: ctx.actor.username, byName: ctx.actor.name }],
  };
  return { state: { hospitals: [...state.hospitals, hospital], seq }, hospital };
}

const CHANGEABLE = ["nom", "kind", "cap", "ll", "note", "specialties"] as const;

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Modifie un hôpital de campagne : ses champs, son occupation, son état.
 * Rend l'état inchangé si rien ne change (une déclaration d'occupation, même
 * identique, change toujours quelque chose : son heure).
 */
export function updateFieldHospital(
  state: FieldState,
  id: string,
  fields: FieldFields,
  ctx: FieldContext,
): { state: FieldState; hospital: FieldHospitalRecord } {
  const current = state.hospitals.find((h) => h.id === id);
  if (!current) throw new FieldNotFoundError(`Hôpital de campagne ${id} introuvable.`);

  if (current.statut === "closed") {
    const others = Object.keys(fields).filter((k) => k !== "statut");
    if (others.length > 0 || fields.statut === undefined || fields.statut === "closed") {
      throw new FieldConflictError(`${current.nom} est replié : rouvrez-le d'abord.`);
    }
  }

  const next: FieldHospitalRecord = { ...current };
  const changed: string[] = [];
  for (const key of CHANGEABLE) {
    const value = fields[key];
    if (value === undefined || equal(value, current[key])) continue;
    (next as unknown as Record<string, unknown>)[key] = value;
    changed.push(key);
  }
  // Le directeur : désigné, remplacé ou retiré (`null`) — comparé par compte, pas par heure.
  if (fields.lead !== undefined && (fields.lead?.matricule ?? null) !== (current.lead?.matricule ?? null)) {
    if (fields.lead) next.lead = fields.lead;
    else delete next.lead;
    changed.push("lead");
  }
  if (fields.incidentId !== undefined && fields.incidentId !== (current.incidentId ?? "")) {
    if (fields.incidentId) next.incidentId = fields.incidentId;
    else delete next.incidentId;
    changed.push("incidentId");
  }
  if (fields.nom !== undefined && changed.includes("nom") && nameTaken(state, fields.nom, id)) {
    throw new FieldConflictError(`Le nom ${fields.nom} est déjà porté par un hôpital de campagne.`);
  }
  const reported = fields.occ !== undefined;
  if (reported) next.occ = fields.occ as number;
  if (next.occ > next.cap) throw new FieldValidationError(`Occupation : ${next.occ} patients pour ${next.cap} lits.`);

  const statusChanged = fields.statut !== undefined && fields.statut !== current.statut;
  if (statusChanged && fields.statut === "closed" && next.occ > 0) {
    throw new FieldConflictError(`Il reste ${next.occ} patient${next.occ > 1 ? "s" : ""} : évacuez-les avant de replier ${current.nom}.`);
  }

  if (changed.length === 0 && !reported && !statusChanged) return { state, hospital: current };

  const by = { at: ctx.at, by: ctx.actor.username, byName: ctx.actor.name };
  let history = current.history;
  if (changed.length > 0) history = withEvent(history, { kind: "changed", ...by, fields: changed });
  if (statusChanged) {
    const to = fields.statut as FieldStatus;
    history = withEvent(history, { kind: "status", ...by, from: current.statut, to });
    next.statut = to;
    next.closedAt = to === "closed" ? ctx.at : null;
  }
  if (reported) {
    next.reportedAt = ctx.at;
    next.reportedByName = ctx.actor.name;
  }
  next.history = history;
  next.updatedAt = ctx.at;
  // Une fiche de démonstration changée par un opérateur devient la sienne : elle reste quand la démonstration s'en va.
  delete next.seeded;
  return { state: { ...state, hospitals: state.hospitals.map((h) => (h.id === id ? next : h)) }, hospital: next };
}

/** L'opération est supprimée : l'hôpital reste, il soigne encore du monde. Il perd seulement son rattachement. */
export function forgetIncident(state: FieldState, incidentId: string): FieldState {
  if (!state.hospitals.some((h) => h.incidentId === incidentId)) return state;
  return {
    ...state,
    hospitals: state.hospitals.map((h) => {
      if (h.incidentId !== incidentId) return h;
      const { incidentId: _gone, ...rest } = h;
      return rest;
    }),
  };
}

/** Retire une fiche (une erreur de saisie : un repli se fait par l'état). */
export function removeFieldHospital(state: FieldState, id: string): FieldState {
  if (!state.hospitals.some((h) => h.id === id)) throw new FieldNotFoundError(`Hôpital de campagne ${id} introuvable.`);
  return { ...state, hospitals: state.hospitals.filter((h) => h.id !== id) };
}

const STATUS_ORDER: Record<FieldStatus, number> = { op: 0, partial: 1, closed: 2 };

/** Ouverts d'abord (opérationnels, puis en montée en puissance), repliés ensuite ; puis par nom. */
export function compareFieldHospitals(a: FieldHospitalRecord, b: FieldHospitalRecord): number {
  return STATUS_ORDER[a.statut] - STATUS_ORDER[b.statut] || a.nom.localeCompare(b.nom, "fr");
}

function isRecord(x: unknown): x is FieldHospitalRecord {
  if (!x || typeof x !== "object") return false;
  const h = x as Record<string, unknown>;
  return (
    typeof h.id === "string" &&
    /^FH-\d+$/.test(h.id) &&
    typeof h.hid === "string" &&
    typeof h.nom === "string" &&
    FIELD_KINDS.includes(h.kind as FieldKind) &&
    typeof h.cap === "number" &&
    typeof h.occ === "number" &&
    FIELD_STATUSES.includes(h.statut as FieldStatus) &&
    Array.isArray(h.ll) &&
    h.ll.length === 2 &&
    typeof h.deployedAt === "string" &&
    Array.isArray(h.history)
  );
}

/** Relit un état enregistré : les entrées illisibles ou en double sont écartées. */
export function restoreFieldState(raw: unknown): FieldState {
  if (!raw || typeof raw !== "object") return emptyFieldState();
  const r = raw as { hospitals?: unknown; seq?: unknown };
  const seen = new Set<string>();
  const hospitals: FieldHospitalRecord[] = [];
  for (const h of Array.isArray(r.hospitals) ? r.hospitals : []) {
    if (!isRecord(h) || seen.has(h.id)) continue;
    seen.add(h.id);
    const { incidentId, ...rest } = h;
    hospitals.push({
      ...rest,
      ...(typeof incidentId === "string" && incidentId ? { incidentId } : {}),
      note: typeof h.note === "string" ? h.note : "",
      specialties: (Array.isArray(h.specialties) ? readSpecialties(h.specialties) : null) ?? [],
      closedAt: typeof h.closedAt === "string" ? h.closedAt : null,
      reportedAt: typeof h.reportedAt === "string" ? h.reportedAt : h.deployedAt,
      reportedByName: typeof h.reportedByName === "string" ? h.reportedByName : "",
      updatedAt: typeof h.updatedAt === "string" ? h.updatedAt : h.deployedAt,
    });
  }
  const top = Math.max(0, ...hospitals.map((h) => parseInt(h.id.slice(3), 10)));
  const seq = typeof r.seq === "number" && Number.isInteger(r.seq) ? Math.max(r.seq, top) : top;
  return { hospitals, seq };
}
