// ============================================================================
// IRIS — liste nominative et parc de véhicules d'une entité : types du contrat et lectures pures
//
// Les fiches viennent de `/units|hospitals|shelters|morgues/:id/members` et
// `…/vehicles` (ADR 0026, 0032). Ce fichier ne fait que les compter, les
// filtrer et vérifier une saisie avant l'envoi : les règles qui comptent sont
// celles du serveur.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { HolderKind, MemberChangeBody, NewMemberBody, NewVehicleBody, VehicleChangeBody } from "@/lib/api-client";

type Schemas = components["schemas"];

export type { HolderKind };
export type MembersView = Schemas["MembersView"];
export type VehiclesView = Schemas["VehiclesView"];
export type MemberView = Schemas["MemberView"];
export type VehicleView = Schemas["VehicleView"];
export type RosterEvent = Schemas["RosterEvent"];
export type CardEngagement = Schemas["CardEngagement"];
export type HolderRef = Schemas["HolderRef"];
export type MemberStatus = MemberView["status"];
export type PersonCategory = MemberView["category"];
export type VehicleKind = VehicleView["kind"];
export type VehicleStatus = VehicleView["status"];

/** Les natures d'entité, dans l'ordre des écrans (Opsnet, Hospinet, Abris, Morgues). */
export const HOLDER_KINDS: readonly HolderKind[] = ["unit", "hospital", "field_hospital", "shelter", "morgue"];

/** Dans l'ordre où l'écran les montre (celui du serveur). */
export const MEMBER_STATUSES: readonly MemberStatus[] = ["deployed", "available", "rest", "unavailable"];
export const VEHICLE_STATUSES: readonly VehicleStatus[] = ["engaged", "available", "maintenance", "out_of_service"];
export const VEHICLE_KINDS: readonly VehicleKind[] = ["light", "truck", "ambulance", "medical", "engineering", "tanker", "bus", "boat", "helicopter", "other"];
export const PERSON_CATEGORIES: readonly PersonCategory[] = ["medical", "paramedical", "rescue", "command", "technical", "logistics", "forensic", "social", "support"];

/** La catégorie proposée à l'inscription, selon l'entité (celle du serveur). */
export const DEFAULT_CATEGORY: Record<HolderKind, PersonCategory> = { unit: "rescue", hospital: "paramedical", field_hospital: "paramedical", shelter: "support", morgue: "forensic" };

/** Bornes du serveur (`ROSTER_LIMITS`). */
export const ROSTER_LIMITS = { id: 20, grade: 30, text: 80, note: 200, skills: 12, skill: 40, phone: 20 } as const;

/** Combien de fiches dans chaque disponibilité ou état. */
export function countBy<S extends string>(cards: readonly { status: S }[], statuses: readonly S[]): Record<S, number> {
  const out = Object.fromEntries(statuses.map((s) => [s, 0])) as Record<S, number>;
  for (const c of cards) out[c.status] = (out[c.status] ?? 0) + 1;
  return out;
}

/** Un texte sans accents ni casse, pour chercher « reanimation » dans « Réanimation ». */
export const fold = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Les personnes d'une disponibilité (ou toutes), dont un champ contient le motif. */
export function filterMembers(members: readonly MemberView[], q: string, status: MemberStatus | "all"): MemberView[] {
  const motif = fold(q.trim());
  return members.filter(
    (m) =>
      (status === "all" || m.status === status) &&
      (!motif || fold(`${m.matricule} ${m.grade} ${m.nom} ${m.fonction} ${m.spec} ${m.skills.join(" ")}`).includes(motif)),
  );
}

/** Les véhicules d'un état (ou tous), dont l'immatriculation, le modèle ou l'observation contient le motif. */
export function filterVehicles(vehicles: readonly VehicleView[], q: string, status: VehicleStatus | "all"): VehicleView[] {
  const motif = fold(q.trim());
  return vehicles.filter((v) => (status === "all" || v.status === status) && (!motif || fold(`${v.plate} ${v.model} ${v.note}`).includes(motif)));
}

// --- saisie -------------------------------------------------------------------

/** Ce que le serveur gardera d'un texte : sans espaces en trop. */
const clean = (v: string) => v.trim().replace(/\s+/g, " ");

export interface MemberDraft {
  matricule: string;
  grade: string;
  nom: string;
  category: PersonCategory;
  fonction: string;
  spec: string;
  /** Les compétences, une par entrée. */
  skills: string[];
  phone: string;
  status: MemberStatus;
  note: string;
  /** L'entité de la fiche ; une autre que celle d'origine : une mutation. */
  holderId: string;
}

export interface VehicleDraft {
  plate: string;
  kind: VehicleKind | "";
  model: string;
  status: VehicleStatus;
  note: string;
  holderId: string;
}

export function memberDraftOf(kind: HolderKind, holderId: string, m?: MemberView | null): MemberDraft {
  return {
    matricule: m?.matricule ?? "",
    grade: m?.grade ?? "",
    nom: m?.nom ?? "",
    category: m?.category ?? DEFAULT_CATEGORY[kind],
    fonction: m?.fonction ?? "",
    spec: m?.spec ?? "",
    skills: m?.skills ? [...m.skills] : [],
    phone: m?.phone ?? "",
    status: m?.status ?? "available",
    note: m?.note ?? "",
    holderId: m?.holderId ?? holderId,
  };
}

export function vehicleDraftOf(holderId: string, v?: VehicleView | null): VehicleDraft {
  return { plate: v?.plate ?? "", kind: v?.kind ?? "", model: v?.model ?? "", status: v?.status ?? "available", note: v?.note ?? "", holderId: v?.holderId ?? holderId };
}

/** Pourquoi la saisie ne peut pas partir : un champ requis vide, un matricule déjà vu, un téléphone illisible. */
export type DraftProblem = "required" | "duplicate" | "phone" | null;

const taken = (value: string, others: readonly string[]) => others.some((o) => o.toLocaleLowerCase() === clean(value).toLocaleLowerCase());

/** Chiffres, espaces, « + », « . », « - », parenthèses (la règle du serveur). */
export const PHONE_PATTERN = /^[0-9+().\- ]+$/;

/** Les compétences telles que le serveur les gardera : nettoyées, sans doublon (casse ignorée), bornées. */
export function cleanSkills(skills: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of skills) {
    const v = clean(raw).slice(0, ROSTER_LIMITS.skill);
    if (v && !out.some((s) => s.toLocaleLowerCase() === v.toLocaleLowerCase())) out.push(v);
  }
  return out.slice(0, ROSTER_LIMITS.skills);
}

/** `others` : les matricules des autres personnes de la liste lue (le serveur vérifie la station entière). */
export function memberProblem(d: MemberDraft, others: readonly string[] = []): DraftProblem {
  if (!clean(d.matricule) || !clean(d.nom)) return "required";
  if (taken(d.matricule, others)) return "duplicate";
  if (clean(d.phone) && !PHONE_PATTERN.test(clean(d.phone))) return "phone";
  return null;
}

export function vehicleProblem(d: VehicleDraft, others: readonly string[] = []): DraftProblem {
  if (!clean(d.plate) || d.kind === "") return "required";
  if (taken(d.plate, others)) return "duplicate";
  return null;
}

export function newMemberBody(d: MemberDraft): NewMemberBody {
  const body: NewMemberBody = { matricule: clean(d.matricule).toUpperCase(), nom: clean(d.nom), status: d.status, category: d.category };
  for (const k of ["grade", "fonction", "spec", "note", "phone"] as const) if (clean(d[k])) body[k] = clean(d[k]);
  const skills = cleanSkills(d.skills);
  if (skills.length > 0) body.skills = skills;
  return body;
}

export function newVehicleBody(d: VehicleDraft): NewVehicleBody {
  const body: NewVehicleBody = { plate: clean(d.plate).toUpperCase(), kind: d.kind as VehicleKind, status: d.status };
  if (clean(d.model)) body.model = clean(d.model);
  if (clean(d.note)) body.note = clean(d.note);
  return body;
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Les seuls champs changés ; `null` quand rien ne change (rien à envoyer). */
export function memberChangeBody(before: MemberView, d: MemberDraft): MemberChangeBody | null {
  const body: MemberChangeBody = {};
  const matricule = clean(d.matricule).toUpperCase();
  if (matricule !== before.matricule) body.matricule = matricule;
  for (const k of ["grade", "nom", "fonction", "spec", "note", "phone"] as const) if (clean(d[k]) !== before[k]) body[k] = clean(d[k]);
  if (d.category !== before.category) body.category = d.category;
  const skills = cleanSkills(d.skills);
  if (!sameList(skills, before.skills)) body.skills = skills;
  if (d.status !== before.status) body.status = d.status;
  if (d.holderId !== before.holderId) body.holderId = d.holderId;
  return Object.keys(body).length > 0 ? body : null;
}

export function vehicleChangeBody(before: VehicleView, d: VehicleDraft): VehicleChangeBody | null {
  const body: VehicleChangeBody = {};
  const plate = clean(d.plate).toUpperCase();
  if (plate !== before.plate) body.plate = plate;
  if (d.kind !== "" && d.kind !== before.kind) body.kind = d.kind;
  for (const k of ["model", "note"] as const) if (clean(d[k]) !== before[k]) body[k] = clean(d[k]);
  if (d.status !== before.status) body.status = d.status;
  if (d.holderId !== before.holderId) body.holderId = d.holderId;
  return Object.keys(body).length > 0 ? body : null;
}

/** L'historique d'une fiche, le plus récent d'abord. */
export function historyOf(card: { history: readonly RosterEvent[] }): RosterEvent[] {
  return [...card.history].reverse();
}
