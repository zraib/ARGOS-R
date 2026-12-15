// ============================================================================
// IRIS — liste nominative et parc de véhicules d'une unité : types du contrat et lectures pures
//
// Les fiches viennent de `/units/:id/members` et `/units/:id/vehicles`
// (ADR 0026). Ce fichier ne fait que les compter, les filtrer et vérifier
// une saisie avant l'envoi : les règles qui comptent sont celles du serveur.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { MemberChangeBody, NewMemberBody, NewVehicleBody, VehicleChangeBody } from "@/lib/api-client";

type Schemas = components["schemas"];

export type MembersView = Schemas["MembersView"];
export type VehiclesView = Schemas["VehiclesView"];
export type MemberView = Schemas["MemberView"];
export type VehicleView = Schemas["VehicleView"];
export type RosterEvent = Schemas["RosterEvent"];
export type MemberStatus = MemberView["status"];
export type VehicleKind = VehicleView["kind"];
export type VehicleStatus = VehicleView["status"];

/** Dans l'ordre où l'écran les montre (celui du serveur). */
export const MEMBER_STATUSES: readonly MemberStatus[] = ["deployed", "available", "rest", "unavailable"];
export const VEHICLE_STATUSES: readonly VehicleStatus[] = ["engaged", "available", "maintenance", "out_of_service"];
export const VEHICLE_KINDS: readonly VehicleKind[] = ["light", "truck", "ambulance", "engineering", "tanker", "other"];

/** Bornes du serveur (`ROSTER_LIMITS`). */
export const ROSTER_LIMITS = { id: 20, grade: 30, text: 80, note: 200 } as const;

/** Combien de fiches dans chaque disponibilité ou état. */
export function countBy<S extends string>(cards: readonly { status: S }[], statuses: readonly S[]): Record<S, number> {
  const out = Object.fromEntries(statuses.map((s) => [s, 0])) as Record<S, number>;
  for (const c of cards) out[c.status] = (out[c.status] ?? 0) + 1;
  return out;
}

const fold = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Les personnes d'une disponibilité (ou toutes), dont un champ contient le motif. */
export function filterMembers(members: readonly MemberView[], q: string, status: MemberStatus | "all"): MemberView[] {
  const motif = fold(q.trim());
  return members.filter(
    (m) => (status === "all" || m.status === status) && (!motif || fold(`${m.matricule} ${m.grade} ${m.nom} ${m.fonction} ${m.spec}`).includes(motif)),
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
  fonction: string;
  spec: string;
  status: MemberStatus;
  note: string;
  /** L'unité de la fiche ; une autre que celle d'origine : une mutation. */
  unitId: string;
}

export interface VehicleDraft {
  plate: string;
  kind: VehicleKind | "";
  model: string;
  status: VehicleStatus;
  note: string;
  unitId: string;
}

export function memberDraftOf(unitId: string, m?: MemberView): MemberDraft {
  return {
    matricule: m?.matricule ?? "",
    grade: m?.grade ?? "",
    nom: m?.nom ?? "",
    fonction: m?.fonction ?? "",
    spec: m?.spec ?? "",
    status: m?.status ?? "available",
    note: m?.note ?? "",
    unitId: m?.unitId ?? unitId,
  };
}

export function vehicleDraftOf(unitId: string, v?: VehicleView): VehicleDraft {
  return { plate: v?.plate ?? "", kind: v?.kind ?? "", model: v?.model ?? "", status: v?.status ?? "available", note: v?.note ?? "", unitId: v?.unitId ?? unitId };
}

/** Pourquoi la saisie ne peut pas partir : un champ requis vide, ou un matricule déjà vu dans la liste. */
export type DraftProblem = "required" | "duplicate" | null;

const taken = (value: string, others: readonly string[]) => others.some((o) => o.toLocaleLowerCase() === clean(value).toLocaleLowerCase());

/** `others` : les matricules des autres personnes de la liste lue (le serveur vérifie la station entière). */
export function memberProblem(d: MemberDraft, others: readonly string[] = []): DraftProblem {
  if (!clean(d.matricule) || !clean(d.nom)) return "required";
  if (taken(d.matricule, others)) return "duplicate";
  return null;
}

export function vehicleProblem(d: VehicleDraft, others: readonly string[] = []): DraftProblem {
  if (!clean(d.plate) || d.kind === "") return "required";
  if (taken(d.plate, others)) return "duplicate";
  return null;
}

export function newMemberBody(d: MemberDraft): NewMemberBody {
  const body: NewMemberBody = { matricule: clean(d.matricule).toUpperCase(), nom: clean(d.nom), status: d.status };
  for (const k of ["grade", "fonction", "spec", "note"] as const) if (clean(d[k])) body[k] = clean(d[k]);
  return body;
}

export function newVehicleBody(d: VehicleDraft): NewVehicleBody {
  const body: NewVehicleBody = { plate: clean(d.plate).toUpperCase(), kind: d.kind as VehicleKind, status: d.status };
  if (clean(d.model)) body.model = clean(d.model);
  if (clean(d.note)) body.note = clean(d.note);
  return body;
}

/** Les seuls champs changés ; `null` quand rien ne change (rien à envoyer). */
export function memberChangeBody(before: MemberView, d: MemberDraft): MemberChangeBody | null {
  const body: MemberChangeBody = {};
  const matricule = clean(d.matricule).toUpperCase();
  if (matricule !== before.matricule) body.matricule = matricule;
  for (const k of ["grade", "nom", "fonction", "spec", "note"] as const) if (clean(d[k]) !== before[k]) body[k] = clean(d[k]);
  if (d.status !== before.status) body.status = d.status;
  if (d.unitId !== before.unitId) body.unitId = d.unitId;
  return Object.keys(body).length > 0 ? body : null;
}

export function vehicleChangeBody(before: VehicleView, d: VehicleDraft): VehicleChangeBody | null {
  const body: VehicleChangeBody = {};
  const plate = clean(d.plate).toUpperCase();
  if (plate !== before.plate) body.plate = plate;
  if (d.kind !== "" && d.kind !== before.kind) body.kind = d.kind;
  for (const k of ["model", "note"] as const) if (clean(d[k]) !== before[k]) body[k] = clean(d[k]);
  if (d.status !== before.status) body.status = d.status;
  if (d.unitId !== before.unitId) body.unitId = d.unitId;
  return Object.keys(body).length > 0 ? body : null;
}

/** L'historique d'une fiche, le plus récent d'abord. */
export function historyOf(card: { history: readonly RosterEvent[] }): RosterEvent[] {
  return [...card.history].reverse();
}
