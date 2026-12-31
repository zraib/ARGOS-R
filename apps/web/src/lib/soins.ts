// ============================================================================
// IRIS — lectures pures des fiches Hospinet et Morgues (ADR 0032)
//
// Ce que la fiche d'un établissement ou d'un site mortuaire dit de son
// personnel et de ses véhicules au moment d'une crise : qui est là, qui est
// parti sur un incident, et combien d'équipes on peut encore former sans
// dégarnir l'établissement. Rien ici ne décide : les nombres aident un
// directeur ou une cellule à choisir, le serveur reste l'autorité.
//
// Les règles d'équipe sont celles de la médecine de catastrophe (doctrine
// plan blanc / ORSEC NOVI, damage control) réduites à leur noyau :
//   • équipe chirurgicale = 1 chirurgien + 1 anesthésiste (médecin
//     anesthésiste-réanimateur ou infirmier anesthésiste) + 1 infirmier de
//     bloc — sans l'un des trois, le bloc n'opère pas ;
//   • équipe médicale projetable (type SMUR, poste médical avancé) =
//     1 médecin + 1 infirmier + 1 véhicule sanitaire disponible ;
//   • équipe d'identification (DVI, INTERPOL) = 1 médecin légiste +
//     1 technicien ou agent d'identification.
// On ne compte que les personnes LIBRES (disponibles, sans engagement) et
// chacune ne remplit qu'un rôle dans une même famille d'équipes. Les deux
// familles d'un établissement puisent dans les mêmes personnes : projeter
// une équipe réduit d'autant ce qui reste au bloc, l'écran le rappelle.
// ============================================================================

import { fold, type MemberView, type VehicleView } from "@/lib/roster";
import type { EngagementView } from "@/lib/registres";
import type { HolderKind, UpdateHospitalBody, UpdateMorgueBody } from "@/lib/api-client";
import type { Hospital, MorgueSite } from "@/lib/types";
import type { Side } from "@/lib/sides";

/** Libre : disponible et sans engagement (la règle du serveur pour engager). */
export const isFreeCard = (c: { status: string; engagement: unknown }) => c.status === "available" && !c.engagement;

// --- effectif ------------------------------------------------------------------

export interface Staffing {
  total: number;
  /** Médecins. */
  medical: number;
  /** Infirmiers, sages-femmes, techniciens, ambulanciers. */
  paramedical: number;
  /** Médecine légale (sites mortuaires). */
  forensic: number;
  /** Toutes les autres catégories (commandement, technique, soutien…). */
  other: number;
  /** Disponibles et sans engagement : ce qu'on peut encore mobiliser. */
  free: number;
  /** Partis sur un incident (engagement en cours). */
  engaged: number;
  rest: number;
  unavailable: number;
}

export function staffingOf(members: readonly MemberView[]): Staffing {
  const s: Staffing = { total: members.length, medical: 0, paramedical: 0, forensic: 0, other: 0, free: 0, engaged: 0, rest: 0, unavailable: 0 };
  for (const m of members) {
    if (m.category === "medical") s.medical += 1;
    else if (m.category === "paramedical") s.paramedical += 1;
    else if (m.category === "forensic") s.forensic += 1;
    else s.other += 1;
    if (m.engagement) s.engaged += 1;
    else if (m.status === "available") s.free += 1;
    else if (m.status === "rest") s.rest += 1;
    else if (m.status === "unavailable") s.unavailable += 1;
  }
  return s;
}

/** Le texte d'une fiche où chercher un métier : fonction et spécialité (pas les compétences annexes). */
const metier = (m: Pick<MemberView, "fonction" | "spec">) => fold(`${m.fonction} ${m.spec}`);
const RE_SURGEON = /chirurg/;
const RE_ANESTH = /anesth/;
const RE_BLOC = /bloc|instrument/;
const RE_TECH = /technicien|laborat|radiolog|biomedical|maintenance/;
const RE_NURSE = /infirm|sage-femme|urgen|reanim|soins/;
const RE_LEGISTE = /legiste|medecine legale/;
const RE_IDENT = /identif|technicien|agent|autops|thanato|mortuaire/;

/** Les véhicules sanitaires (transport de blessés). */
export const isSanitary = (v: Pick<VehicleView, "kind">) => v.kind === "ambulance" || v.kind === "medical" || v.kind === "helicopter";

export interface CareTeams {
  /** Équipes chirurgicales formables avec les personnes libres. */
  surgical: number;
  /** Le maillon qui manque le plus (celui qui borne le nombre d'équipes). */
  surgicalLimit: "surgeon" | "anesthesia" | "bloc" | null;
  /** Équipes médicales projetables (médecin + infirmier + véhicule sanitaire libres). */
  projectable: number;
  projectableLimit: "doctor" | "nurse" | "vehicle" | null;
  /** Personnes libres par rôle (pour dire ce qui manque). */
  free: { surgeon: number; anesthesia: number; bloc: number; doctor: number; nurse: number; vehicle: number };
}

/** Le rôle qui borne une équipe : le plus rare (le premier dans l'ordre en cas d'égalité). */
function limitOf<K extends string>(counts: Record<K, number>, order: readonly K[]): K | null {
  let best: K | null = null;
  for (const k of order) if (best === null || counts[k] < counts[best]) best = k;
  return best;
}

/** Ce qu'une fiche doit dire pour entrer dans une équipe : la liste d'une entité comme le registre de la station le disent. */
type TeamMember = Pick<MemberView, "status" | "engagement" | "category" | "fonction" | "spec" | "skills">;
type TeamVehicle = Pick<VehicleView, "status" | "engagement" | "kind">;

export function careTeams(members: readonly TeamMember[], vehicles: readonly TeamVehicle[]): CareTeams {
  const free = members.filter(isFreeCard);
  // Équipes chirurgicales : chaque personne prend le premier rôle qu'elle peut tenir.
  let surgeon = 0;
  let anesthesia = 0;
  let bloc = 0;
  for (const m of free) {
    const t = metier(m);
    if (m.category === "medical" && RE_SURGEON.test(t)) surgeon += 1;
    else if ((m.category === "medical" || m.category === "paramedical") && RE_ANESTH.test(t)) anesthesia += 1;
    else if (m.category === "paramedical" && (RE_BLOC.test(t) || m.skills.some((s) => RE_BLOC.test(fold(s))))) bloc += 1;
  }
  // Équipes projetables : un médecin, un infirmier (pas un technicien), un véhicule sanitaire libre.
  const doctor = free.filter((m) => m.category === "medical").length;
  const nurse = free.filter((m) => m.category === "paramedical" && !RE_TECH.test(metier(m)) && RE_NURSE.test(metier(m))).length;
  const vehicle = vehicles.filter((v) => isSanitary(v) && isFreeCard(v)).length;
  const s = { surgeon, anesthesia, bloc };
  const p = { doctor, nurse, vehicle };
  const surgical = Math.min(surgeon, anesthesia, bloc);
  const projectable = Math.min(doctor, nurse, vehicle);
  return {
    surgical,
    surgicalLimit: limitOf(s, ["surgeon", "anesthesia", "bloc"] as const),
    projectable,
    projectableLimit: limitOf(p, ["doctor", "nurse", "vehicle"] as const),
    free: { surgeon, anesthesia, bloc, doctor, nurse, vehicle },
  };
}

export interface IdentificationTeams {
  teams: number;
  limit: "legiste" | "technician" | null;
  free: { legiste: number; technician: number };
}

/** Équipes d'identification (DVI) d'un site mortuaire : un médecin légiste et un technicien libres. */
export function identificationTeams(members: readonly TeamMember[]): IdentificationTeams {
  let legiste = 0;
  let technician = 0;
  for (const m of members.filter(isFreeCard)) {
    if (m.category !== "forensic") continue;
    const t = metier(m);
    if (RE_LEGISTE.test(t)) legiste += 1;
    else if (RE_IDENT.test(t)) technician += 1;
  }
  const free = { legiste, technician };
  return { teams: Math.min(legiste, technician), limit: limitOf(free, ["legiste", "technician"] as const), free };
}

/** Véhicules : combien au total, libres, partis sur un incident, immobilisés. */
export function fleetOf(vehicles: readonly VehicleView[]): { total: number; free: number; engaged: number; down: number; sanitary: number } {
  return {
    total: vehicles.length,
    free: vehicles.filter(isFreeCard).length,
    engaged: vehicles.filter((v) => !!v.engagement).length,
    down: vehicles.filter((v) => v.status === "maintenance" || v.status === "out_of_service").length,
    sanitary: vehicles.filter(isSanitary).length,
  };
}

/** Les engagements en cours d'une entité, la relève d'abord puis les plus anciens. */
export function holderEngagements(open: readonly EngagementView[], kind: HolderKind, id: string): EngagementView[] {
  return open
    .filter((e) => e.status === "open" && e.holderKind === kind && e.holderId === id)
    .sort((a, b) => Number(b.relief) - Number(a.relief) || Number(a.incidentOpen) - Number(b.incidentOpen) || b.hours - a.hours);
}

// --- chiffres déclarés d'un établissement ----------------------------------------

export interface HospitalFigures {
  lits: number;
  occ: number;
  rea: number;
  reaOcc: number;
  staff: number;
  amb: number;
  heli: number;
}

export const HOSPITAL_FIGURE_KEYS = ["lits", "occ", "rea", "reaOcc", "staff", "amb", "heli"] as const;

export const hospitalFiguresOf = (h: Hospital): HospitalFigures => ({
  lits: h.lits,
  occ: h.occ,
  rea: h.rea,
  reaOcc: h.reaOcc,
  staff: h.staff,
  amb: h.amb,
  heli: h.heli,
});

/** Pourquoi les chiffres ne peuvent pas partir (les règles du serveur et le bon sens). */
export function hospitalFiguresProblem(f: HospitalFigures): "beds" | "occ" | "rea" | null {
  if (f.lits < 1) return "beds";
  if (f.occ > f.lits) return "occ";
  if (f.reaOcc > f.rea) return "rea";
  return null;
}

/** Les seuls chiffres changés ; `null` : rien à envoyer. */
export function hospitalChangeBody(before: Hospital, f: HospitalFigures): UpdateHospitalBody | null {
  const body: UpdateHospitalBody = {};
  for (const k of HOSPITAL_FIGURE_KEYS) if (Math.floor(f[k]) !== before[k]) body[k] = Math.max(0, Math.floor(f[k]));
  return Object.keys(body).length > 0 ? body : null;
}

// --- fiche d'un site mortuaire ----------------------------------------------------

export type MorgueDeclaredStatus = "op" | "partial" | "closed";

export interface MorgueDraft {
  nom: string;
  type: NonNullable<MorgueSite["type"]>;
  capacity: number;
  staff: number;
  /** « Plein » se constate, il ne se déclare pas. */
  statut: MorgueDeclaredStatus;
  /** Choisi à la main ; absent, il suit l'hôpital qui abrite la morgue (`sideOfMorgue`). */
  side?: Side;
}

export const morgueDraftOf = (s: MorgueSite): MorgueDraft => ({
  nom: s.nom,
  type: s.type ?? (s.kind === "mobile" ? "truck" : "temporary"),
  capacity: s.capacity,
  staff: s.staff,
  statut: s.statut === "full" ? "op" : s.statut,
  side: s.side,
});

export function morgueProblem(d: MorgueDraft): "name" | null {
  const n = d.nom.trim().replace(/\s+/g, " ");
  return n.length < 2 ? "name" : null;
}

export function morgueChangeBody(before: MorgueSite, d: MorgueDraft): UpdateMorgueBody | null {
  const body: UpdateMorgueBody = {};
  const nom = d.nom.trim().replace(/\s+/g, " ");
  if (nom !== before.nom) body.nom = nom;
  if (d.type !== (before.type ?? morgueDraftOf(before).type)) body.type = d.type;
  if (Math.floor(d.capacity) !== before.capacity) body.capacity = Math.max(0, Math.floor(d.capacity));
  if (Math.floor(d.staff) !== before.staff) body.staff = Math.max(0, Math.floor(d.staff));
  if (d.statut !== (before.statut === "full" ? "op" : before.statut)) body.statut = d.statut;
  if (d.side && d.side !== before.side) body.side = d.side;
  return Object.keys(body).length > 0 ? body : null;
}

// --- le réseau de soins, vu par la console (Hospinet) ------------------------------
//
// La charge d'un établissement suit les paliers de la synthèse Hospinet
// (`occLevel`) : saturé à partir de 92 % des lits armés occupés, tendu à
// partir de 75 %. Un établissement qui n'a rien déclaré n'est ni nominal ni
// saturé : il est « non déclaré », et ses lits ne comptent nulle part.

export const HOSP_SATURATED = 92;
export const HOSP_TIGHT = 75;

export type HospitalLoad = "ok" | "tight" | "saturated" | "unknown";
export const HOSPITAL_LOADS: readonly HospitalLoad[] = ["ok", "tight", "saturated", "unknown"];

type Declared = Pick<Hospital, "reportedAt" | "lits" | "occ" | "rea" | "reaOcc" | "reserved">;

/** Occupation déclarée (0–100), `null` sans déclaration. */
export function hospitalOccupancy(h: Declared): number | null {
  if (!h.reportedAt) return null;
  return h.lits > 0 ? Math.round((100 * h.occ) / h.lits) : 0;
}

/** Palier d'une occupation (0–100) ; `null` : non déclarée. */
export function loadOfOccupancy(p: number | null): HospitalLoad {
  if (p === null || !Number.isFinite(p)) return "unknown";
  if (p >= HOSP_SATURATED) return "saturated";
  if (p >= HOSP_TIGHT) return "tight";
  return "ok";
}

/** Palier de charge d'un établissement. */
export function hospitalLoad(h: Declared): HospitalLoad {
  return loadOfOccupancy(hospitalOccupancy(h));
}

/**
 * Lits qu'on peut encore attribuer : armés − occupés − RÉSERVÉS (une EVASAN
 * acceptée mais pas encore arrivée tient déjà son lit). `null` sans déclaration.
 */
export function assignableBeds(h: Declared): number | null {
  if (!h.reportedAt) return null;
  return Math.max(0, h.lits - h.occ - (h.reserved ?? 0));
}

/** Lits de réanimation libres déclarés ; `null` sans déclaration. */
export function freeIcu(h: Declared): number | null {
  if (!h.reportedAt) return null;
  return Math.max(0, h.rea - h.reaOcc);
}

export interface NetworkFigures {
  /** Établissements qui ont déclaré leur occupation. */
  declared: number;
  beds: number;
  occupied: number;
  free: number;
  icu: number;
  icuFree: number;
  /** Occupation des lits déclarés (0–100), `null` si personne n'a déclaré. */
  occupancy: number | null;
  byLoad: Record<HospitalLoad, number>;
}

/** Les chiffres d'un ensemble d'établissements, sur les seuls déclarés. */
export function networkFigures(list: readonly Declared[]): NetworkFigures {
  const out: NetworkFigures = { declared: 0, beds: 0, occupied: 0, free: 0, icu: 0, icuFree: 0, occupancy: null, byLoad: { ok: 0, tight: 0, saturated: 0, unknown: 0 } };
  for (const h of list) {
    out.byLoad[hospitalLoad(h)] += 1;
    if (!h.reportedAt) continue;
    out.declared += 1;
    out.beds += h.lits;
    out.occupied += h.occ;
    out.free += assignableBeds(h) ?? 0;
    out.icu += h.rea;
    out.icuFree += freeIcu(h) ?? 0;
  }
  out.occupancy = out.beds > 0 ? Math.round((100 * out.occupied) / out.beds) : null;
  return out;
}

/** Ce qu'une entité a de parti sur un incident, par nature, et ce qui doit être relevé. */
export interface HolderEngaged {
  id: string;
  name: string;
  total: number;
  people: number;
  vehicles: number;
  stock: number;
  relief: number;
}

/** Le registre des engagements lu par entité : celles qui ont à relever d'abord, puis les plus engagées. */
export function engagedByHolder(open: readonly EngagementView[], kind: HolderKind): HolderEngaged[] {
  const map = new Map<string, HolderEngaged>();
  for (const x of open) {
    if (x.status !== "open" || x.holderKind !== kind) continue;
    const cur = map.get(x.holderId) ?? { id: x.holderId, name: x.holderName, total: 0, people: 0, vehicles: 0, stock: 0, relief: 0 };
    cur.total += 1;
    if (x.kind === "person") cur.people += 1;
    else if (x.kind === "vehicle") cur.vehicles += 1;
    else cur.stock += 1;
    if (x.relief) cur.relief += 1;
    map.set(x.holderId, cur);
  }
  return [...map.values()].sort((a, b) => b.relief - a.relief || b.total - a.total || a.name.localeCompare(b.name, "fr"));
}
