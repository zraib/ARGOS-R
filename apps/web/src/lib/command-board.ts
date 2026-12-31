// ============================================================================
// IRIS — le COIA coordonne ses PC FAR ; la Place d'Armes met ses moyens à leur
// disposition (ADR 0068)
//
//   « Il active un PC FAR par région et coordonne lui-même. »
//   « Elle met ses unités, ses hôpitaux et son matériel à la disposition du PC FAR. »
//
// Deux lectures, tirées de ce que le magasin tient déjà : où en est le
// dispositif, région par région, et ce que la région offre à celui qui conduit.
// Module pur : ni magasin ni API.
// ============================================================================

import { farState, tacticalPosts, type FarState } from "@/lib/command";
import { isActiveIncident } from "@/lib/derive";
import { distKmExact } from "@/lib/geo";
import { commitmentsOf, pendingImpediment, unitsOn } from "@/lib/engagements";
import { fieldFree } from "@/lib/field-hospitals";
import { freeBeds } from "@/lib/hospitals";
import { stockEngageable, isLow } from "@/lib/materiel";
import { isFree, type MeansDirectoryView } from "@/lib/registres";
import type { Role } from "@/lib/roles";
import { sideOfHospital, sideOfUnit } from "@/lib/sides";
import type { DispatchNeed } from "@/lib/data/dispatch";
import type { Engagement } from "@/lib/store/shared";
import type { FieldHospital, Hospital, Incident, Unit } from "@/lib/types";

/** Une opération, telle que le COIA la suit parmi les autres. */
export interface CommandRow {
  incident: Incident;
  state: FarState;
  /** Le chef du PC FAR qui conduit ; vide si le poste ne l'est plus. */
  chief?: string;
  /** L'opération pour laquelle ce PC FAR a été activé, quand ce n'est pas celle-ci. */
  leadId?: string;
  /** Les zones que tiennent ses PC tactiques ; vide pour « tout l'incident ». */
  zones: string[];
  /** Unités militaires au travail. */
  units: number;
  /** Demandes montées jusqu'au COIA. */
  waiting: number;
  /** Ordres qu'une unité ne peut pas exécuter, sans décision. */
  blocked: number;
  /** L'heure du dernier point de situation. */
  pointAt?: string;
}

export interface CommandRegion {
  region: string;
  rows: CommandRow[];
  /** PC FAR distincts en place : celui qui conduit deux opérations compte une fois. */
  fars: number;
}

export interface CommandBoardInput {
  incidents: readonly Incident[];
  units: readonly Unit[];
  engagements: readonly Engagement[];
  needs: readonly Pick<DispatchNeed, "incidentId" | "level" | "status">[];
  points: readonly { incidentId: string; at: string }[];
}

/** Une opération qui attend le COIA, puis les critiques que personne ne conduit, puis le reste. */
function rank(r: CommandRow): number {
  if (r.state === "requested" || r.state === "end_proposed") return 0;
  if (r.waiting > 0 || r.blocked > 0) return 1;
  const led = r.state === "active";
  if (!led && r.incident.sev === "high") return 2;
  return led ? 3 : 4;
}

/** Ce qui se montre d'abord : tout, sauf l'opération que personne ne presse (ni critique, ni PC FAR, ni demande). */
export const pressing = (r: CommandRow): boolean => rank(r) < 4;

/** Le dispositif du pays : les opérations ouvertes, par région, la plus pressante d'abord. */
export function commandBoard({ incidents, units, engagements, needs, points }: CommandBoardInput): CommandRegion[] {
  const military = new Set(units.filter((u) => sideOfUnit(u) === "military").map((u) => u.id));
  const regions = new Map<string, CommandRow[]>();
  for (const incident of incidents) {
    if (!isActiveIncident(incident)) continue;
    const far = incident.command?.far;
    const state = farState(incident);
    const at = points.filter((p) => p.incidentId === incident.id).map((p) => p.at).sort().at(-1);
    const chief = far && !far.ended ? far.seats.find((s) => s.role === "far_chef")?.name : undefined;
    const row: CommandRow = {
      incident,
      state,
      ...(chief ? { chief } : {}),
      ...(far?.leadId && !far.ended ? { leadId: far.leadId } : {}),
      zones: tacticalPosts(incident).map((p) => p.zone),
      units: unitsOn(incident, engagements).filter((id) => military.has(id)).length,
      waiting: needs.filter((n) => n.incidentId === incident.id && n.status === "open" && n.level === "coia").length,
      blocked: engagements.filter((e) => e.incidentId === incident.id && e.mission && pendingImpediment(e.mission)).length,
      ...(at ? { pointAt: at } : {}),
    };
    regions.set(incident.region, [...(regions.get(incident.region) ?? []), row]);
  }
  return [...regions.entries()]
    .map(([region, rows]) => ({
      region,
      rows: rows.sort((a, b) => rank(a) - rank(b) || a.incident.id.localeCompare(b.incident.id)),
      fars: new Set(rows.filter((r) => r.state === "active" || r.state === "end_proposed").map((r) => r.leadId ?? r.incident.id)).size,
    }))
    .sort((a, b) => rank(a.rows[0]) - rank(b.rows[0]) || a.region.localeCompare(b.region, "fr"));
}

// --- ce que la région offre au PC FAR ------------------------------------------

/** Ceux qui lisent les moyens de la région : le PC FAR, qui y puise, la Place d'Armes, qui les met à sa disposition, et ceux qui sont au-dessus. */
const DRAWERS: readonly Role[] = ["superadmin", "admin", "coia", "strategic", "place_arme", "far_chef", "far_planification", "far_operations", "far_logistique"];
export const drawsOnRegion = (role: Role): boolean => DRAWERS.includes(role);

export interface RegionUnit {
  unit: Unit;
  /** Les opérations ouvertes où elle sert. */
  serves: string[];
  /** L'ordre qui l'y tient, s'il y en a un ; sans lui, c'est la fiche de l'incident qui la nomme. */
  order?: Engagement;
  /** Peut-elle partir ? */
  free: boolean;
  /** Son parc : véhicules libres sur ceux qu'elle tient, articles à envoyer, et ceux sous leur seuil. */
  vehicles?: { free: number; total: number };
  items?: { ready: number; low: number };
}

export interface RegionHospital {
  id: string;
  name: string;
  field: boolean;
  beds: number;
  /** `null` : l'établissement n'a rien déclaré. */
  free: number | null;
}

export interface RegionMeans {
  units: RegionUnit[];
  hospitals: RegionHospital[];
}

/** La région d'un hôpital de campagne : celle de son hôpital de rattachement, sinon celle de l'hôpital le plus proche. */
export function fieldRegion(fh: Pick<FieldHospital, "hid" | "ll">, hospitals: readonly Hospital[]): string | undefined {
  const near = hospitals.find((h) => h.id === fh.hid) ?? hospitals.reduce<Hospital | undefined>((best, h) => (!best || distKmExact(h.ll, fh.ll) < distKmExact(best.ll, fh.ll) ? h : best), undefined);
  return near?.region;
}

export function regionMeans(
  region: string,
  src: { units: readonly Unit[]; incidents: readonly Incident[]; engagements: readonly Engagement[]; hospitals: readonly Hospital[]; fields: readonly FieldHospital[]; means: MeansDirectoryView | null },
): RegionMeans {
  const serving = new Map(commitmentsOf(src.incidents, src.engagements).map((c) => [c.unitId, c]));
  const units = src.units
    .filter((u) => u.region === region && sideOfUnit(u) === "military")
    .map((unit): RegionUnit => {
      const held = serving.get(unit.id);
      const serves = held?.incidentIds ?? [];
      const park = src.means && {
        vehicles: src.means.vehicles.filter((v) => v.holderKind === "unit" && v.holderId === unit.id),
        stock: src.means.stock.filter((s) => s.unitId === unit.id),
      };
      return {
        unit,
        serves,
        ...(held?.order ? { order: held.order } : {}),
        free: serves.length === 0 && unit.dispo !== "deployed",
        ...(park ? { vehicles: { free: park.vehicles.filter(isFree).length, total: park.vehicles.length } } : {}),
        ...(park ? { items: { ready: park.stock.filter((s) => stockEngageable(s) > 0).length, low: park.stock.filter(isLow).length } } : {}),
      };
    })
    .sort((a, b) => Number(b.free) - Number(a.free) || b.unit.readiness - a.unit.readiness);
  const hospitals = [
    ...src.hospitals.filter((h) => h.region === region && sideOfHospital(h) === "military").map((h) => ({ id: h.id, name: h.nom, field: false, beds: h.lits, free: freeBeds(h) })),
    ...src.fields.filter((h) => h.kind === "mil_field" && fieldRegion(h, src.hospitals) === region).map((h) => ({ id: h.id, name: h.nom, field: true, beds: h.cap, free: fieldFree(h) })),
  ];
  return { units, hospitals };
}
