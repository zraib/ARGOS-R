// ============================================================================
// IRIS — ordres de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Une unité que la fiche d'un incident nomme a reçu un ordre (ADR 0071) : celles
// du jeu de démonstration aussi, sinon l'opération montrée engage des unités à
// qui personne n'a rien demandé (ADR 0080). Les heures se comptent depuis
// l'incident ; un pas qui tomberait dans le futur n'a pas encore eu lieu.
//
// Chaque ordre porte `seeded: true`, qui tombe au premier geste d'un opérateur :
// passer à `SEED_DEMO_DATA=off` retire ce qui en reste.
// ============================================================================

import type { Incident } from "@/modules/domain/domain.types";
import { SEED_UNITS } from "@/modules/domain/seed.data";
import { PAST_ENGAGEMENTS } from "@/modules/domain/seed.history";
import type { Impediment, Milestone, MissionSnapshot, MissionState, Party } from "@/modules/missions/domain/mission";
import { isRequested, sideOfCorps } from "@/shared/sides";

/** Un ordre sans son numéro : la station le donne en le semant. */
export type DemoMission = Omit<MissionSnapshot, "id">;

/** Ce qu'un ordre reprend de l'incident qu'il sert. */
export type DemoIncidents = readonly Pick<Incident, "id" | "titre" | "createdAt">[];

interface Seed {
  incidentId: string;
  unitId: string;
  from: Party;
  /** Minutes après l'incident. */
  issued: number;
  accepted: number;
  enRoute: number;
  onSite?: number;
  /** L'arrivée vue par le PC tactique. */
  seen?: { at: number; by: string };
  completed?: number;
}

interface TaskSeed extends Omit<Seed, "seen" | "enRoute"> {
  label: string;
  zone: string;
  note?: string;
  impediment?: { at: number; reason: string; decided: { at: number; by: string; note: string } };
}

const FAR_OPS: Party = { role: "far_operations", userId: "b.haddad" };
const PCT_OPS: Party = { role: "pct_operations", userId: "z.lahlou" };
const PCO_MARRAKECH: Party = { role: "pco_operations", userId: "o.chraibi" };
const PCO_CASABLANCA: Party = { role: "pco_operations", userId: "o.kadiri" };
const PLACE_CASABLANCA: Party = { role: "place_arme", userId: "p.casa" };
/** La Place d'Armes d'une région, le PC opérationnel d'une autre : la démonstration n'y a pas de compte. */
const PLACE: Party = { role: "place_arme" };
const PCO: Party = { role: "pco_operations" };

const ORDERS: readonly Seed[] = [
  // Le séisme : le régiment aéroporté part avant même que le PC FAR soit activé, le génie sur son ordre.
  { incidentId: "INC-2616", unitId: "U3", from: PLACE, issued: 8, accepted: 11, enRoute: 20, onSite: 62, seen: { at: 66, by: "z.lahlou" } },
  { incidentId: "INC-2616", unitId: "U2", from: FAR_OPS, issued: 44, accepted: 47, enRoute: 55, onSite: 98, seen: { at: 104, by: "z.lahlou" } },
  { incidentId: "INC-2617", unitId: "U14", from: PCO_MARRAKECH, issued: 18, accepted: 21, enRoute: 25, onSite: 58 },
  // D'Oujda à la vallée de l'Ourika, la route est longue.
  { incidentId: "INC-2617", unitId: "U5", from: FAR_OPS, issued: 165, accepted: 171, enRoute: 190, onSite: 850 },
  { incidentId: "INC-2612", unitId: "U7", from: PCO_CASABLANCA, issued: 4, accepted: 6, enRoute: 9, onSite: 23 },
  { incidentId: "INC-2612", unitId: "U8", from: PCO_CASABLANCA, issued: 6, accepted: 9, enRoute: 16, onSite: 44 },
  { incidentId: "INC-2613", unitId: "U9", from: PLACE_CASABLANCA, issued: 22, accepted: 28, enRoute: 41, onSite: 86 },
  { incidentId: "INC-2614", unitId: "U1", from: PCO_CASABLANCA, issued: 7, accepted: 10, enRoute: 17, onSite: 79 },
  { incidentId: "INC-2615", unitId: "U10", from: PLACE_CASABLANCA, issued: 26, accepted: 38, enRoute: 52, onSite: 71 },
  { incidentId: "INC-2618", unitId: "U11", from: PCO, issued: 15, accepted: 19, enRoute: 28, onSite: 112 },
  { incidentId: "INC-2618", unitId: "U12", from: PLACE, issued: 34, accepted: 47, enRoute: 60, onSite: 131 },
  { incidentId: "INC-2620", unitId: "U4", from: PLACE, issued: 95, accepted: 104, enRoute: 160, onSite: 670 },
  { incidentId: "INC-2622", unitId: "U3", from: PLACE, issued: 12, accepted: 15, enRoute: 27, onSite: 64, completed: 540 },
  // L'année écoulée, close et archivée.
  ...PAST_ENGAGEMENTS.map((e) => ({ ...e, from: sideOfCorps(SEED_UNITS.find((u) => u.id === e.unitId)?.corps) === "military" ? PLACE : PCO })),
];

const TASKS: readonly TaskSeed[] = [
  {
    incidentId: "INC-2616", unitId: "U2", from: PCT_OPS, issued: 106, accepted: 109, onSite: 121,
    label: "Rouvrir la piste d'Aghbar", zone: "Piste d'Aghbar",
    note: "Un passage pour les ambulances d'abord, la largeur d'un camion ensuite.",
    impediment: {
      at: 236, reason: "Un éboulement tient encore au PK 12, un seul bulldozer ne suffit pas.",
      decided: { at: 243, by: "m.kettani", note: "Ouvrez un passage à pied pour les brancards ; le second bulldozer est demandé à la Cellule logistique." },
    },
  },
  {
    incidentId: "INC-2616", unitId: "U3", from: PCT_OPS, issued: 70, accepted: 73, onSite: 96,
    label: "Rechercher les habitants des quatre douars isolés", zone: "Zone de recherche de Tikht",
  },
];

/** Celui qui répond pour l'unité, là où la démonstration lui donne un compte. */
const UNIT_LEADS: Readonly<Record<string, string>> = { U2: "s.bennani", U3: "n.fassi" };

function timeline(seed: Omit<Seed, "enRoute"> & { enRoute?: number }, incidents: DemoIncidents, now: Date): Omit<DemoMission, "kind" | "label" | "payload"> | null {
  const corps = SEED_UNITS.find((u) => u.id === seed.unitId)?.corps;
  const start = Date.parse(incidents.find((i) => i.id === seed.incidentId)?.createdAt ?? "");
  if (Number.isNaN(start)) return null;
  const at = (minutes: number): string => new Date(start + minutes * 60_000).toISOString();
  const past = (minutes: number | undefined): minutes is number => minutes !== undefined && start + minutes * 60_000 <= now.getTime();
  if (!past(seed.issued)) return null;

  const by = UNIT_LEADS[seed.unitId] ?? "demo-resp_unit";
  const accepted = past(seed.accepted);
  const milestones: Milestone[] = [];
  if (past(seed.enRoute)) milestones.push({ key: "en_route", at: at(seed.enRoute), by });
  if (past(seed.onSite)) milestones.push({ key: "on_site", at: at(seed.onSite), by });
  const state: MissionState = past(seed.completed) ? "completed" : milestones.length > 0 ? "in_progress" : accepted ? "accepted" : "issued";
  const steps = [seed.issued, seed.accepted, seed.enRoute, seed.onSite, seed.seen?.at, seed.completed].filter(past);
  return {
    incidentId: seed.incidentId,
    from: seed.from,
    to: { role: "resp_unit", entity: seed.unitId },
    state,
    milestones,
    ...(state === "completed" ? { reason: "Opération close." } : {}),
    ...(sideOfCorps(corps) === "military" && !isRequested(corps) ? { binding: true } : {}),
    ...(seed.seen && past(seed.seen.at) ? { arrival: { at: at(seed.seen.at), by: seed.seen.by } } : {}),
    issuedAt: at(seed.issued),
    ...(accepted ? { acceptedAt: at(seed.accepted) } : {}),
    updatedAt: at(Math.max(...steps)),
    seeded: true,
  };
}

/**
 * Les ordres et les tâches de la démonstration, du plus ancien au plus récent :
 * l'ordre où une station les numérote. `incidents` sont ceux que la station
 * garde, dont l'heure n'est pas toujours celle du jeu d'aujourd'hui.
 */
export function demoMissions(incidents: DemoIncidents, now: Date): DemoMission[] {
  const nameOf = (unitId: string) => SEED_UNITS.find((u) => u.id === unitId)?.nom ?? unitId;
  const orders = ORDERS.flatMap((seed): DemoMission[] => {
    const base = timeline(seed, incidents, now);
    const titre = incidents.find((i) => i.id === seed.incidentId)?.titre ?? seed.incidentId;
    return base ? [{ ...base, kind: "order", label: `${nameOf(seed.unitId)} — ${titre}`, payload: { kind: "order", unitId: seed.unitId } }] : [];
  });
  const tasks = TASKS.flatMap((seed): DemoMission[] => {
    const base = timeline(seed, incidents, now);
    if (!base) return [];
    const after = (minutes: number): string => new Date(Date.parse(base.issuedAt) + (minutes - seed.issued) * 60_000).toISOString();
    const hit = seed.impediment;
    const over = hit && Date.parse(after(hit.decided.at)) <= now.getTime();
    const impediments: Impediment[] = over
      ? [{ reason: hit.reason, at: after(hit.at), by: base.milestones[0]?.by ?? "demo-resp_unit", decision: { verdict: "maintained", note: hit.decided.note, at: after(hit.decided.at), by: hit.decided.by } }]
      : [];
    return [{
      ...base,
      kind: "task",
      label: seed.label,
      payload: { kind: "task", unitId: seed.unitId, zone: seed.zone, ...(seed.note ? { note: seed.note } : {}) },
      ...(impediments.length ? { impediments, updatedAt: after(hit!.decided.at) } : {}),
    }];
  });
  return [...orders, ...tasks].sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
}
