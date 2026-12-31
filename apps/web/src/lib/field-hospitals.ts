// ============================================================================
// IRIS — hôpitaux de campagne : types du contrat et lectures pures
//
// Le réseau ouvert vient de `/field-hospitals`, les fiches d'un établissement
// (repliés compris) de `/hospitals/:id/field-hospitals` (ADR 0027). Ce
// fichier ne fait que vérifier une saisie avant l'envoi et préparer ce qui
// part : les règles qui comptent sont celles du serveur.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { FieldHospitalChangeBody, NewFieldHospitalBody } from "@/lib/api-client";
import { leadPatch, type LeadChoice } from "@/lib/leads";
import { incidentPatch } from "@/lib/shelter-incident";

type Schemas = components["schemas"];
export type FieldBoardView = Schemas["FieldBoardView"];
export type FieldHospitalView = Schemas["FieldHospitalView"];
export type FieldEvent = Schemas["FieldEvent"];
export type FieldKind = FieldHospitalView["kind"];
export type FieldStatus = FieldHospitalView["statut"];
export type CareSpecialty = FieldHospitalView["specialties"][number];

/**
 * Les spécialités qu'un hôpital de campagne peut déclarer (ADR 0035) : les
 * services du référentiel d'un établissement, dans le même ordre que le
 * serveur, pour que deux fiches qui disent la même chose se lisent pareil.
 */
export const CARE_SPECIALTIES: readonly CareSpecialty[] = [
  "urgences", "rea", "chirurgie", "orthopedie", "chir_digest", "medecine", "pediatrie", "maternite", "cardio", "pneumo",
  "neuro", "geriatrie", "hepato", "nephro", "rhumato", "orl", "ophtalmo", "oncologie", "psychiatrie", "reeducation",
];

/** Dans l'ordre où l'écran les montre (celui du serveur). */
export const FIELD_STATUSES: readonly FieldStatus[] = ["op", "partial", "closed"];
export const FIELD_KINDS: readonly FieldKind[] = ["mil_field", "civ_field"];

/** Le numéro d'un hôpital de campagne (`FH-1`) ne se confond pas avec celui d'un établissement (`H4`). */
export const isFieldId = (id: string): boolean => /^FH-\d+$/.test(id);

/** Bornes du serveur (`FIELD_LIMITS`). */
export const FIELD_LIMITS = { name: 80, note: 300, beds: 2000 } as const;

/** Ce que le serveur gardera d'un texte : sans espaces en trop. */
const clean = (v: string) => v.trim().replace(/\s+/g, " ");
const fold = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Un nombre entier saisi (« 48 »), ou `null`. */
export function readCount(v: string): number | null {
  const t = v.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}

/** Une coordonnée saisie, virgule ou point décimal (« 31,22 »), ou `null`. */
export function readCoord(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export interface FieldDraft {
  nom: string;
  kind: FieldKind;
  cap: string;
  occ: string;
  statut: FieldStatus;
  lat: string;
  lon: string;
  note: string;
  /** Les spécialités cochées, dans l'ordre de la liste. */
  specialties: CareSpecialty[];
  /** Le directeur désigné, un compte de la plateforme (ADR 0035). */
  lead: LeadChoice | null;
  /** L'opération servie (ADR 0049) ; vide pour aucune. */
  incidentId: string;
}

/** La saisie de départ : la fiche, ou un déploiement au réseau et à la position de l'établissement. */
export function fieldDraftOf(board: Pick<FieldBoardView, "defaultKind" | "defaultLl">, h?: FieldHospitalView): FieldDraft {
  const [lon, lat] = h?.ll ?? board.defaultLl;
  return {
    nom: h?.nom ?? "",
    kind: h?.kind ?? board.defaultKind,
    cap: h ? String(h.cap) : "",
    occ: h ? String(h.occ) : "0",
    statut: h?.statut ?? "op",
    lat: String(lat),
    lon: String(lon),
    note: h?.note ?? "",
    specialties: [...(h?.specialties ?? [])],
    lead: h?.lead ? { matricule: h.lead.matricule, nom: h.lead.nom, ...(h.lead.grade ? { grade: h.lead.grade } : {}) } : null,
    incidentId: h?.incidentId ?? "",
  };
}

export type FieldProblem = "required" | "number" | "over" | "position" | "duplicate" | "occupied";

/**
 * Ce qui empêche l'envoi, ou `null`. `taken` : les noms déjà portés dans la
 * station (sauf celui de la fiche), comparés sans casse ni accents.
 */
export function fieldProblem(d: FieldDraft, taken: readonly string[]): FieldProblem | null {
  if (!clean(d.nom) || !d.cap.trim() || !d.lat.trim() || !d.lon.trim()) return "required";
  const cap = readCount(d.cap);
  const occ = readCount(d.occ || "0");
  if (cap === null || cap < 1 || cap > FIELD_LIMITS.beds || occ === null) return "number";
  if (occ > cap) return "over";
  const lat = readCoord(d.lat);
  const lon = readCoord(d.lon);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return "position";
  const nom = fold(clean(d.nom));
  if (taken.some((t) => fold(t) === nom)) return "duplicate";
  if (d.statut === "closed" && occ > 0) return "occupied";
  return null;
}

/** Le corps d'un déploiement (saisie déjà vérifiée). */
export function newFieldBody(d: FieldDraft): NewFieldHospitalBody {
  const body: NewFieldHospitalBody = {
    nom: clean(d.nom),
    kind: d.kind,
    cap: readCount(d.cap) ?? 0,
    occ: readCount(d.occ || "0") ?? 0,
    statut: d.statut === "closed" ? "op" : d.statut,
    ll: [readCoord(d.lon) ?? 0, readCoord(d.lat) ?? 0],
  };
  const note = clean(d.note);
  if (note) body.note = note;
  if (d.specialties.length) body.specialties = CARE_SPECIALTIES.filter((x) => d.specialties.includes(x));
  if (d.lead) body.lead = d.lead.matricule;
  if (d.incidentId) body.incidentId = d.incidentId;
  return body;
}

/** Ce qui a changé par rapport à la fiche, ou `null` s'il n'y a rien à envoyer. */
export function fieldChangeBody(h: FieldHospitalView, d: FieldDraft): FieldHospitalChangeBody | null {
  const body: FieldHospitalChangeBody = {};
  const nom = clean(d.nom);
  if (nom !== h.nom) body.nom = nom;
  if (d.kind !== h.kind) body.kind = d.kind;
  const cap = readCount(d.cap);
  if (cap !== null && cap !== h.cap) body.cap = cap;
  const occ = readCount(d.occ || "0");
  if (occ !== null && occ !== h.occ) body.occ = occ;
  if (d.statut !== h.statut) body.statut = d.statut;
  const lon = readCoord(d.lon);
  const lat = readCoord(d.lat);
  if (lon !== null && lat !== null && (lon !== h.ll[0] || lat !== h.ll[1])) body.ll = [lon, lat];
  const note = clean(d.note);
  if (note !== h.note) body.note = note;
  const specialties = CARE_SPECIALTIES.filter((x) => d.specialties.includes(x));
  if (specialties.join() !== (h.specialties ?? []).join()) body.specialties = specialties;
  const lead = leadPatch(h.lead, d.lead);
  if (lead !== undefined) body.lead = lead;
  // Une opération tue ne se lit pas, donc ne se change pas d'ici.
  const serves = h.incidentElsewhere ? undefined : incidentPatch(h.incidentId, d.incidentId);
  if (serves !== undefined) body.incidentId = serves;
  return Object.keys(body).length > 0 ? body : null;
}

/** Ouverts et repliés, chacun dans l'ordre du serveur. */
export function splitBoard(hospitals: readonly FieldHospitalView[]): { open: FieldHospitalView[]; closed: FieldHospitalView[] } {
  return { open: hospitals.filter((h) => h.statut !== "closed"), closed: hospitals.filter((h) => h.statut === "closed") };
}

/** Lits libres : ni occupés, ni réservés pour un blessé attendu (ADR 0048). */
export const fieldFree = (h: { cap: number; occ: number; reserved?: number }): number => Math.max(0, h.cap - h.occ - (h.reserved ?? 0));

/** Taux d'occupation en pour cent (0 sans lit). */
export function fieldOccupancy(h: { cap: number; occ: number }): number {
  return h.cap > 0 ? (h.occ / h.cap) * 100 : 0;
}

/** L'historique d'une fiche, le plus récent d'abord. */
export function historyOf(h: { history: readonly FieldEvent[] }): FieldEvent[] {
  return [...h.history].reverse();
}
