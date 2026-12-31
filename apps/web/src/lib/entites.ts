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
import { needsRemark, orderedNeeds, type ShelterNeed } from "@/lib/shelter-needs";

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
  /**
   * Repas : un repère de PLANIFICATION (trois prises par jour), pas une norme.
   * La norme Sphère de sécurité alimentaire porte sur l'apport, 2 100 kcal par
   * personne et par jour ; l'écran écrit les deux.
   */
  mealsPerPersonDay: 3,
  kcalPerPersonDay: 2100,
} as const;

/** Seuils d'occupation de la section : tendu à 75 %, critique (saturé) à 92 %. */
export const OCCUPANCY_TIGHT = 75;
export const OCCUPANCY_FULL = 92;

/** Taux d'occupation : les seuils de toutes les jauges de la section (tendu à 75 %, critique à 92 %). */
export function occupancyLevel(pct: number): Niveau {
  if (pct >= OCCUPANCY_FULL) return "critique";
  if (pct >= OCCUPANCY_TIGHT) return "tendu";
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

// --- abri : besoins du jour, recensement --------------------------------------------

export interface ShelterNeeds {
  /** Eau minimale par jour, en mètres cubes (une décimale). */
  waterM3: number;
  /** Repas à servir par jour (trois par personne hébergée). */
  meals: number;
  /** Latrines au minimum. */
  toilets: number;
  /** Encadrants qu'il faudrait au repère tenable (1 pour 50). */
  staffNeeded: number;
  /** Encadrants qui MANQUENT pour l'atteindre, d'après l'effectif retenu. */
  staffShort: number;
}

/** Ce qu'un abri consomme et réclame chaque jour, pour `occupants` hébergés et `staff` encadrants en poste. */
export function shelterNeeds(occupants: number, staff: number): ShelterNeeds {
  const o = Math.max(0, occupants);
  const staffNeeded = staffing(o, staff).needed;
  return {
    waterM3: Math.round((o * SHELTER_RULES.waterLitresPerPersonDay) / 100) / 10,
    meals: o * SHELTER_RULES.mealsPerPersonDay,
    toilets: Math.ceil(o / SHELTER_RULES.peoplePerToilet),
    staffNeeded,
    staffShort: Math.max(0, staffNeeded - Math.max(0, staff)),
  };
}

export interface ShelterCensus {
  children: number;
  adults: number;
  elderly: number;
  /** Hébergés que le recensement par âge ne couvre pas encore. */
  unknown: number;
  /** Un recensement par âge a-t-il été saisi (au moins une personne) ? */
  counted: boolean;
}

/**
 * Le recensement par âge d'un abri, rapporté à ses hébergés. Un recensement
 * absent n'est PAS « zéro enfant » : tous les hébergés sont alors « non
 * recensés ». Un recensement plus grand que les hébergés (fiche ancienne) est
 * borné : on ne dessine pas plus de monde qu'il n'y en a.
 */
export function shelterCensus(s: { occupants: number; children: number; adults: number; elderly: number }): ShelterCensus {
  const occupants = Math.max(0, s.occupants);
  let rest = occupants;
  const take = (v: number) => {
    const x = Math.min(Math.max(0, v), rest);
    rest -= x;
    return x;
  };
  const children = take(s.children);
  const adults = take(s.adults);
  const elderly = take(s.elderly);
  return { children, adults, elderly, unknown: rest, counted: s.children + s.adults + s.elderly > 0 };
}

// --- abris : le réseau ----------------------------------------------------------------

/** Famille d'un abri : camp de tentes, bâtiment en dur, hybride (les deux, ADR 0054), ou type pas encore renseigné sur la fiche. */
export type ShelterFamily = "tentes" | "dur" | "hybride" | "unknown";
export const SHELTER_FAMILY_ORDER: readonly ShelterFamily[] = ["tentes", "dur", "hybride", "unknown"];

/**
 * Un abri enregistré avant la typologie n'a pas de type : le serveur le lit
 * « en dur, nature inconnue ». L'écran ne l'invente pas : il le range à part,
 * là où un opérateur voit qu'il reste à le renseigner.
 */
export const shelterFamily = (s: { kind?: "tentes" | "dur" | "hybride" | null }): ShelterFamily => s.kind ?? "unknown";

/** Le rang d'un état d'approvisionnement : la rupture d'abord. */
export const SUPPLY_RANK: Record<"critical" | "low" | "ok", number> = { critical: 0, low: 1, ok: 2 };

type NetworkShelter = {
  id: string;
  nom: string;
  ville: string;
  capacity: number;
  occupants: number;
  staff: number;
  supplies: "critical" | "low" | "ok";
  needs: string;
  needItems?: readonly string[];
  children: number;
  adults: number;
  elderly: number;
};

export interface NetworkReading {
  shelters: number;
  communes: number;
  capacity: number;
  occupants: number;
  placesLeft: number;
  /** Occupation du réseau ; `null` sans aucune place déclarée. */
  pct: number | null;
  /** Abris par saturation (disponible, tendu, saturé). */
  bySaturation: Record<Niveau, number>;
  /** Recensement cumulé, et la part des enfants parmi les recensés (`null` sans recensement). */
  census: { children: number; adults: number; elderly: number; counted: number };
  childrenPct: number | null;
  /** Encadrement d'ensemble, d'après l'effectif déclaré des fiches. */
  staff: number;
  staffing: StaffingReading;
  /** Abris dont l'encadrement est critique. */
  understaffed: number;
  /**
   * Besoins du jour du réseau : la SOMME des besoins de chaque abri (une
   * latrine ou un encadrant ne se partage pas entre deux sites).
   */
  needs: ShelterNeeds;
  /** Abris en rupture, puis en approvisionnement faible, les plus pleins d'abord. */
  /** Abris en rupture : besoins cochés (dans l'ordre de la liste) et remarque, à nommer par l'écran. */
  rupture: { id: string; nom: string; needs: string; needItems: ShelterNeed[] }[];
  low: { id: string; nom: string; needs: string; needItems: ShelterNeed[] }[];
}

/** La lecture d'ensemble d'un réseau d'abris : ce que le bandeau et la bande des besoins affichent. */
export function networkReading(list: readonly NetworkShelter[]): NetworkReading {
  const bySaturation: Record<Niveau, number> = { ok: 0, tendu: 0, critique: 0 };
  const census = { children: 0, adults: 0, elderly: 0, counted: 0 };
  const needs: ShelterNeeds = { waterM3: 0, meals: 0, toilets: 0, staffNeeded: 0, staffShort: 0 };
  let capacity = 0;
  let occupants = 0;
  let staff = 0;
  let understaffed = 0;
  let litres = 0;
  for (const s of list) {
    const r = shelterReading(s);
    bySaturation[r.occupancy] += 1;
    capacity += Math.max(0, s.capacity);
    occupants += Math.max(0, s.occupants);
    staff += Math.max(0, s.staff);
    if (r.staffing.level === "critique" && s.occupants > 0) understaffed += 1;
    const c = shelterCensus(s);
    census.children += c.children;
    census.adults += c.adults;
    census.elderly += c.elderly;
    const d = shelterNeeds(s.occupants, s.staff);
    litres += Math.max(0, s.occupants) * SHELTER_RULES.waterLitresPerPersonDay;
    needs.meals += d.meals;
    needs.toilets += d.toilets;
    needs.staffNeeded += d.staffNeeded;
    needs.staffShort += d.staffShort;
  }
  needs.waterM3 = Math.round(litres / 100) / 10;
  census.counted = census.children + census.adults + census.elderly;
  const fullest = [...list].sort((a, b) => shelterReading(b).pct - shelterReading(a).pct || a.nom.localeCompare(b.nom, "fr"));
  const brief = (s: NetworkShelter) => ({ id: s.id, nom: s.nom, needs: needsRemark(s.needs), needItems: orderedNeeds(s.needItems) });
  return {
    shelters: list.length,
    communes: new Set(list.map((s) => s.ville.trim().toLocaleLowerCase("fr")).filter(Boolean)).size,
    capacity,
    occupants,
    placesLeft: Math.max(0, capacity - occupants),
    pct: capacity > 0 ? Math.round((100 * occupants) / capacity) : null,
    bySaturation,
    census,
    childrenPct: census.counted > 0 ? Math.round((100 * census.children) / census.counted) : null,
    staff,
    staffing: staffing(occupants, staff),
    understaffed,
    needs,
    rupture: fullest.filter((s) => s.supplies === "critical").map(brief),
    low: fullest.filter((s) => s.supplies === "low").map(brief),
  };
}

/** Les abris du plus plein au plus libre ; à égalité, la rupture d'approvisionnement d'abord, puis le nom. */
export function byOccupancy<T extends { capacity: number; occupants: number; staff: number; supplies: "critical" | "low" | "ok"; nom: string }>(list: readonly T[]): T[] {
  return [...list].sort(
    (a, b) => shelterReading(b).pct - shelterReading(a).pct || SUPPLY_RANK[a.supplies] - SUPPLY_RANK[b.supplies] || a.nom.localeCompare(b.nom, "fr"),
  );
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
