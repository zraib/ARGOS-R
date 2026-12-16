// ============================================================================
// IRIS — lectures pures des fiches d'unité et d'abri (Opsnet, Abris ; ADR 0032)
//
// Ce que les écrans calculent à partir de ce que le serveur sert : l'effectif
// nommé d'une unité, la lecture opérationnelle d'un abri (taux, places, eau,
// latrines, encadrement), les engagements en cours d'une entité. Aucune règle
// de gestion ici : le serveur tranche ; ces fonctions ne font que compter.
// ============================================================================

import type { EngagementView, EngagementsBoardView, ReleaseTarget } from "@/lib/registres";
import type { HolderKind, MemberView, VehicleView } from "@/lib/roster";

/** Paramètres d'URL qui ouvrent une fiche : `/capacite/opsnet?unite=U2`, `/capacite/abris?abri=S3`. */
export const UNIT_PARAM = "unite";
export const SHELTER_PARAM = "abri";

export type Niveau = "ok" | "tendu" | "critique";

// --- abri : lecture opérationnelle -------------------------------------------------

/**
 * Repères de planification d'un abri.
 *
 * Eau et latrines : normes minimales Sphère (édition 2018) — 15 litres par
 * personne et par jour pour boire, cuisiner et l'hygiène ; une latrine pour
 * 20 personnes au plus dans un lieu collectif.
 *
 * Encadrement : Sphère ne fixe pas de ratio de personnel pour un abri. La
 * station retient un repère simple de gestion de site collectif : un encadrant
 * EN POSTE pour 50 personnes hébergées au plus est tenable ; jusqu'à 100,
 * c'est tendu ; au-delà (ou personne en poste), c'est critique. C'est un
 * repère de commandement, affiché comme tel, pas une norme.
 */
export const SHELTER_RULES = {
  waterLitresPerPersonDay: 15,
  peoplePerToilet: 20,
  peoplePerStaffOk: 50,
  peoplePerStaffTight: 100,
} as const;

/** Taux d'occupation : les seuils de toutes les jauges de la section (tendu à 75 %, critique à 92 %). */
export function occupancyLevel(pct: number): Niveau {
  if (pct >= 92) return "critique";
  if (pct >= 75) return "tendu";
  return "ok";
}

/** Une personne de la liste nominative est EN POSTE si elle est disponible ou déployée (pas au repos, pas indisponible). */
export const onDuty = (members: readonly Pick<MemberView, "status">[]) => members.filter((m) => m.status === "available" || m.status === "deployed").length;

export interface StaffingReading {
  /** Personnes hébergées par encadrant en poste ; `null` sans encadrant ou sans hébergés. */
  ratio: number | null;
  level: Niveau;
  /** Encadrants qu'il faudrait au repère tenable. */
  needed: number;
}

export function staffing(occupants: number, staffOnDuty: number): StaffingReading {
  const needed = Math.ceil(Math.max(0, occupants) / SHELTER_RULES.peoplePerStaffOk);
  if (occupants <= 0) return { ratio: null, level: "ok", needed: 0 };
  if (staffOnDuty <= 0) return { ratio: null, level: "critique", needed };
  const ratio = Math.ceil(occupants / staffOnDuty);
  const level: Niveau = ratio <= SHELTER_RULES.peoplePerStaffOk ? "ok" : ratio <= SHELTER_RULES.peoplePerStaffTight ? "tendu" : "critique";
  return { ratio, level, needed };
}

export interface ShelterReading {
  pct: number;
  occupancy: Niveau;
  placesLeft: number;
  /** Encadrants en poste retenus, et d'où vient le chiffre. */
  staff: number;
  staffSource: "named" | "declared";
  /** Personnes inscrites sur la liste nominative de l'abri (0 si elle n'est pas lue). */
  listed: number;
  staffing: StaffingReading;
  /** Eau minimale par jour, en mètres cubes (une décimale). */
  waterM3: number;
  toilets: number;
}

/**
 * La lecture opérationnelle d'un abri. `named` : la liste nominative de l'abri
 * quand elle est lue. Règle : la liste ne remplace l'effectif déclaré sur la
 * fiche que si elle est complète (au moins autant d'inscrits que de déclarés) ;
 * elle dit alors qui est réellement en poste (disponible ou déployé). Une liste
 * partielle sous-compterait l'encadrement : on garde le chiffre déclaré.
 */
export function shelterReading(
  s: { capacity: number; occupants: number; staff: number },
  named: readonly Pick<MemberView, "status">[] | null = null,
): ShelterReading {
  const occupants = Math.max(0, s.occupants);
  const pct = s.capacity > 0 ? Math.round((100 * occupants) / s.capacity) : occupants > 0 ? 100 : 0;
  const declared = Math.max(0, s.staff);
  const listed = named?.length ?? 0;
  const fromList = named !== null && listed > 0 && listed >= declared;
  const staff = fromList ? onDuty(named) : declared;
  return {
    pct,
    occupancy: occupancyLevel(pct),
    placesLeft: Math.max(0, s.capacity - occupants),
    staff,
    staffSource: fromList ? "named" : "declared",
    listed,
    staffing: staffing(occupants, staff),
    waterM3: Math.round((occupants * SHELTER_RULES.waterLitresPerPersonDay) / 100) / 10,
    toilets: Math.ceil(occupants / SHELTER_RULES.peoplePerToilet),
  };
}

/** Ce que la fiche d'un abri refuse avant l'envoi : plus d'hébergés que de places, un recensement plus grand que les hébergés. */
export function shelterFormProblem(f: { capacity: number; occupants: number; adults: number; children: number; elderly: number }): "occupants" | "census" | null {
  if (f.occupants > f.capacity) return "occupants";
  if (f.adults + f.children + f.elderly > f.occupants) return "census";
  return null;
}

// --- unité ---------------------------------------------------------------------------

/** L'effectif nommé d'une unité rapporté à son effectif déclaré (en points, borné à 100). */
export function namedCoverage(named: number, declared: number): number | null {
  if (declared <= 0) return null;
  return Math.min(100, Math.round((100 * named) / declared));
}

/** Un parc d'unité : combien d'articles, combien sous le seuil, combien à réparer ou hors service. */
export function parkReading(items: readonly { stock: number; threshold: number; cond: string }[]) {
  return {
    total: items.length,
    low: items.filter((i) => i.stock < i.threshold).length,
    repair: items.filter((i) => i.cond === "repair").length,
    oos: items.filter((i) => i.cond === "oos").length,
  };
}

// --- engagements d'une entité ----------------------------------------------------------

/** Seuil de relève du serveur quand le registre n'est pas lisible (`ENGAGEMENT_LIMITS.reliefHours`). */
export const RELIEF_HOURS = 12;

/** Une ligne d'engagement de la fiche, qu'elle vienne du registre ou des fiches de la liste. */
export interface HolderEngagement {
  id: string;
  kind: EngagementView["kind"];
  label: string;
  detail: string;
  incidentId: string;
  incidentLabel: string;
  mission: string;
  since: string;
  hours: number;
  relief: boolean;
  /** L'incident est clos : l'engagement est à libérer. */
  closed: boolean;
  qty: number;
  /**
   * Lu sur la fiche de la ressource mais absent du registre lisible par ce
   * compte (incident hors de son périmètre) : affiché, pas libérable d'ici.
   */
  outside?: boolean;
}

/** Les engagements ouverts du registre dont la ressource appartient à l'entité, les plus anciens d'abord. */
export function engagementsOfHolder(board: EngagementsBoardView | null, kind: HolderKind, id: string): HolderEngagement[] {
  if (!board) return [];
  return board.open
    .filter((e) => e.holderKind === kind && e.holderId === id)
    .map((e) => ({
      id: e.id,
      kind: e.kind,
      label: e.label,
      detail: e.detail,
      incidentId: e.incidentId,
      incidentLabel: e.incidentLabel,
      mission: e.mission,
      since: e.assignedAt,
      hours: e.hours,
      relief: e.relief,
      closed: !e.incidentOpen,
      qty: e.qty,
    }))
    .sort((a, b) => a.since.localeCompare(b.since));
}

const hoursSince = (iso: string, now: number) => Math.max(0, Math.floor((now - Date.parse(iso)) / 3_600_000));

/**
 * Les engagements lus sur les fiches de la liste nominative et du parc, pour un
 * compte qui ne lit pas le registre : personnes et véhicules seulement.
 */
export function engagementsFromCards(
  members: readonly MemberView[],
  vehicles: readonly VehicleView[],
  now: number = Date.now(),
  reliefHours: number = RELIEF_HOURS,
): HolderEngagement[] {
  const rows: HolderEngagement[] = [];
  for (const m of members) {
    if (!m.engagement) continue;
    const hours = hoursSince(m.engagement.since, now);
    rows.push({
      id: m.engagement.engagementId,
      kind: "person",
      label: [m.grade, m.nom].filter(Boolean).join(" "),
      detail: [m.fonction, m.spec].filter(Boolean).join(" · "),
      incidentId: m.engagement.incidentId,
      incidentLabel: m.engagement.incidentLabel,
      mission: m.engagement.mission,
      since: m.engagement.since,
      hours,
      relief: hours >= reliefHours,
      closed: false,
      qty: 1,
    });
  }
  for (const v of vehicles) {
    if (!v.engagement) continue;
    const hours = hoursSince(v.engagement.since, now);
    rows.push({
      id: v.engagement.engagementId,
      kind: "vehicle",
      label: v.plate,
      detail: v.model,
      incidentId: v.engagement.incidentId,
      incidentLabel: v.engagement.incidentLabel,
      mission: v.engagement.mission,
      since: v.engagement.since,
      hours,
      relief: hours >= reliefHours,
      closed: false,
      qty: 1,
    });
  }
  return rows.sort((a, b) => a.since.localeCompare(b.since));
}

/**
 * Le registre d'abord ; puis les engagements que les fiches montrent et que le
 * registre de ce compte ne contient pas (incident hors de son périmètre). Sans
 * cette jonction, un volet annoncerait « aucun engagement » sous une liste
 * nominative qui affiche des personnes déployées.
 */
export function mergeEngagements(fromBoard: readonly HolderEngagement[], fromCards: readonly HolderEngagement[]): HolderEngagement[] {
  const known = new Set(fromBoard.map((r) => r.id));
  const outside = fromCards.filter((r) => !known.has(r.id)).map((r) => ({ ...r, outside: true }));
  return [...fromBoard, ...outside].sort((a, b) => a.since.localeCompare(b.since));
}

export const releaseTargetOfRow = (r: HolderEngagement): ReleaseTarget => ({
  id: r.id,
  kind: r.kind,
  label: r.label,
  detail: r.detail,
  incidentLabel: r.incidentLabel,
  qty: r.qty,
});

/** Les incidents où l'entité a des ressources, du plus fourni au moins fourni. */
export function incidentsOf(rows: readonly HolderEngagement[]): { incidentId: string; label: string; n: number }[] {
  const map = new Map<string, { incidentId: string; label: string; n: number }>();
  for (const r of rows) {
    const cur = map.get(r.incidentId) ?? { incidentId: r.incidentId, label: r.incidentLabel, n: 0 };
    cur.n += 1;
    map.set(r.incidentId, cur);
  }
  return [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, "fr"));
}
