// ============================================================================
// IRIS — triage de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré : les points
// de tri du séisme du Haut Atlas (dont un déjà fermé), celui des crues de
// l'Ourika, et l'entrée de l'HMC Amizmiz. Les fiches sont tirées d'une règle
// fixe, pas du hasard : la même station rejoue la même démonstration. Les plus
// anciennes victimes sont déjà admises ou laissées libres, les plus récentes
// attendent sur site ; trois demandes de lit sont en cours.
//
// Chaque point et chaque fiche porte `seeded: true` : passer à
// `SEED_DEMO_DATA=off` retire ce qui en reste, et garde ce que les opérateurs
// ont enregistré.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { HOSPITALS_MA } from "@/modules/domain/hospitals.data";
import type {
  BedRequest,
  SiteRef,
  TriageActor,
  TriageColor,
  TriageEvent,
  TriagePoint,
  TriageStage,
  TriageState,
  TriageVictim,
} from "@/modules/triage/domain/triage";

interface DemoPoint {
  id: string;
  name: string;
  /** Ouvert il y a… (minutes). */
  openedAgo: number;
  /** Fermé il y a… (minutes) ; absent s'il est ouvert. */
  closedAgo?: number;
  medic: TriageActor;
  counts: Record<TriageColor, number>;
  incidentId: string;
  /** L'hôpital de campagne dont il trie les arrivées. */
  entry?: SiteRef;
}

const hospital = (id: string): SiteRef => ({ kind: "hospital", id, nom: HOSPITALS_MA.find((h) => h.id === id)?.nom ?? id });
const AMIZMIZ: SiteRef = { kind: "field_hospital", id: "FH-1", nom: "HMC Amizmiz" };
const TALAT: SiteRef = { kind: "field_hospital", id: "FH-2", nom: "HMC Talat N'Yaaqoub" };

const MEDICS = {
  bennani: { username: "demo-med-1", name: "Méd. Cne. H. Bennani" },
  ouazzani: { username: "demo-med-2", name: "Méd. Lt. K. Ouazzani" },
  idrissi: { username: "demo-inf-3", name: "Inf. Maj. N. Idrissi" },
  tazi: { username: "demo-med-4", name: "Méd. Cne. S. Tazi" },
  zerouali: { username: "n.zerouali", name: "Médecin-Cdt Nadia Zerouali" },
} satisfies Record<string, TriageActor>;

/** Le régulateur des évacuations : c'est lui qui fait partir et arriver les victimes. */
const REGULATEUR: TriageActor = { username: "demo-regul", name: "Adj. R. Chraibi" };

/** L'équipe opérations du PC tactique : elle demande les lits, et reçoit les réponses. */
const OPERATIONS: TriageActor = { username: "z.lahlou", name: DEMO_PEOPLE.pctOperations };

const SEISME = "INC-2616";
const CRUES = "INC-2617";

const POINTS: DemoPoint[] = [
  { id: "TP-1", name: "PMA Amizmiz", openedAgo: 7 * 60, medic: MEDICS.bennani, counts: { red: 6, yellow: 14, green: 31, black: 3 }, incidentId: SEISME },
  { id: "TP-2", name: "PMA Talat N'Yaaqoub", openedAgo: 6 * 60 + 40, medic: MEDICS.ouazzani, counts: { red: 4, yellow: 9, green: 18, black: 2 }, incidentId: SEISME },
  { id: "TP-3", name: "Point de tri Tizi N'Test", openedAgo: 6 * 60, medic: MEDICS.idrissi, counts: { red: 2, yellow: 6, green: 11, black: 1 }, incidentId: SEISME },
  {
    id: "TP-4",
    name: "Point de regroupement Ouirgane",
    openedAgo: 6 * 60 + 50,
    closedAgo: 2 * 60,
    medic: MEDICS.bennani,
    counts: { red: 1, yellow: 2, green: 3, black: 0 },
    incidentId: SEISME,
  },
  { id: "TP-5", name: "Entrée de l'HMC Amizmiz", openedAgo: 5 * 60, medic: MEDICS.zerouali, counts: { red: 1, yellow: 3, green: 2, black: 0 }, incidentId: SEISME, entry: AMIZMIZ },
  { id: "TP-6", name: "Point de regroupement Setti Fatma", openedAgo: 4 * 60, medic: MEDICS.tazi, counts: { red: 2, yellow: 4, green: 6, black: 1 }, incidentId: CRUES },
];

const DESTINATIONS: Record<Exclude<TriageColor, "black">, SiteRef[]> = {
  red: [hospital("H4"), hospital("HC072")],
  yellow: [AMIZMIZ, hospital("HC073"), TALAT],
  green: [AMIZMIZ],
};

const NOTES: Record<TriageColor, string[]> = {
  red: ["Polytraumatisé, détresse respiratoire.", "Écrasement d'un membre inférieur, garrot posé.", "Traumatisme crânien, Glasgow 9."],
  yellow: ["Fracture fermée de l'avant-bras.", "Plaie profonde du cuir chevelu, pansement compressif."],
  green: ["Contusions, marche seul."],
  black: ["Décès constaté par le médecin du point."],
};

/**
 * Étape d'une victime selon sa catégorie et son rang dans la catégorie : les
 * urgences absolues partent vite, les blessés légers sont souvent laissés
 * libres après soins, les décédés restent au point.
 */
function stageOf(color: TriageColor, i: number, point: DemoPoint): TriageStage {
  if (color === "black") return "site";
  if (point.entry) return color === "green" ? (["released", "site"] as const)[i % 2] : i < 2 ? "hospital" : "site";
  if (point.closedAgo !== undefined) return color === "green" ? "released" : "hospital";
  if (color === "red") return (["hospital", "evacuating", "site"] as const)[i % 3];
  if (color === "yellow") return (["hospital", "hospital", "evacuating", "site"] as const)[i % 4];
  return (["hospital", "released", "released", "site", "site"] as const)[i % 5];
}

/** Minutes au point avant le départ, puis sur la route : l'urgence absolue part la première, et aucun trajet ne ressemble au précédent. */
const WAIT: Record<TriageColor, number> = { red: 16, yellow: 27, green: 41, black: 0 };
const waitOf = (color: TriageColor, order: number): number => WAIT[color] + ((order * 13) % 12);
const rideOf = (order: number): number => 32 + ((order * 17) % 41);

/** Rang de départ : les victimes déjà parties ont été triées les premières. */
const AGE_RANK: Record<TriageStage, number> = { hospital: 0, released: 1, evacuating: 2, site: 3, morgue: 4 };

export function demoTriageState(now: Date): TriageState {
  const t = now.getTime();
  const ago = (minutes: number) => new Date(t - minutes * 60_000).toISOString();
  const event = (kind: TriageEvent["kind"], minutes: number, who: TriageActor, extra: Partial<TriageEvent> = {}): TriageEvent => ({
    kind,
    at: ago(minutes),
    by: who.username,
    byName: who.name,
    ...extra,
  });

  const points: TriagePoint[] = POINTS.map((p) => ({
    id: p.id,
    name: p.name,
    open: p.closedAgo === undefined,
    incidentId: p.incidentId,
    ...(p.entry ? { fieldHospitalId: p.entry.id } : {}),
    createdAt: ago(p.openedAgo),
    by: p.medic.username,
    byName: p.medic.name,
    updatedAt: ago(p.closedAgo ?? p.openedAgo),
    seeded: true,
  }));

  // Les fiches à créer, avant de leur donner une heure.
  const drafts: { point: DemoPoint; color: TriageColor; stage: TriageStage; i: number; order: number }[] = [];
  for (const point of POINTS) {
    for (const color of ["red", "yellow", "green", "black"] as const) {
      for (let i = 0; i < point.counts[color]; i++) {
        const stage = stageOf(color, i, point);
        drafts.push({ point, color, stage, i, order: drafts.length });
      }
    }
  }
  // Les plus anciennes d'abord (déjà parties), en mêlant points et catégories.
  drafts.sort((a, b) => AGE_RANK[a.stage] - AGE_RANK[b.stage] || ((a.order * 37) % 101) - ((b.order * 37) % 101));

  const victims: TriageVictim[] = drafts.map((d, k) => {
    // De 6 h 20 à 12 min avant maintenant, à intervalle régulier.
    const span = 380 - 12;
    const taggedAgo = Math.round(380 - (k * span) / Math.max(1, drafts.length - 1));
    const choices = d.color === "black" ? [] : DESTINATIONS[d.color];
    const to = d.stage !== "evacuating" && d.stage !== "hospital" ? undefined : (d.point.entry ?? choices[d.i % choices.length]);
    const destination = to?.nom ?? "";
    // Une urgence absolue sur quatre avait d'abord été classée en urgence relative.
    const upgraded = d.color === "red" && d.i % 4 === 3;
    const history: TriageEvent[] = [event("tagged", taggedAgo, d.point.medic, { color: upgraded ? "yellow" : d.color })];
    if (upgraded) history.push(event("retriaged", taggedAgo - 6, d.point.medic, { color: "red" }));
    const wait = waitOf(d.color, d.order);
    const reservedAgo = Math.max(9, taggedAgo - wait + 7);
    if (d.point.entry) {
      if (d.stage === "hospital") history.push(event("moved", Math.max(4, taggedAgo - 15), d.point.medic, { stage: "hospital", destination }));
    } else if (to) {
      history.push(event("bed_reserved", reservedAgo, REGULATEUR, { destination }));
      history.push(event("moved", Math.max(8, taggedAgo - wait), REGULATEUR, { stage: "evacuating", destination }));
      if (d.stage === "hospital") history.push(event("moved", Math.max(4, taggedAgo - wait - rideOf(d.order)), REGULATEUR, { stage: "hospital", destination }));
    }
    if (d.stage === "released") history.push(event("moved", Math.max(4, taggedAgo - 40), d.point.medic, { stage: "released" }));
    const notes = NOTES[d.color];
    return {
      id: `TV-${k + 1}`,
      tag: `T-${1001 + k}`,
      color: d.color,
      pointId: d.point.id,
      stage: d.stage,
      destination,
      note: d.i % 4 === 0 ? notes[(d.i / 4) % notes.length] : "",
      ...(d.i % 6 === 4 && d.color !== "green" ? { military: true } : {}),
      ...(to && d.stage === "hospital" ? { admitted: to } : {}),
      ...(to && d.stage === "evacuating"
        ? { bed: { ...to, state: "reserved" as const, at: ago(reservedAgo), by: REGULATEUR.username, byName: REGULATEUR.name, answeredAt: ago(reservedAgo) } }
        : {}),
      triagedAt: history[0].at,
      updatedAt: history[history.length - 1].at,
      history,
      seeded: true,
    };
  });

  // Trois demandes en cours : un militaire que l'hôpital le plus proche n'a pas pu
  // prendre, une fracture ouverte attendue à l'HMC, un départ prêt vers Marrakech.
  const waiting = (pointId: string, color: TriageColor) => victims.find((v) => v.pointId === pointId && v.color === color && v.stage === "site" && !v.bed);
  const ask = (v: TriageVictim | undefined, to: SiteRef, minutes: number, state: BedRequest["state"], patch: Partial<TriageVictim> = {}) => {
    if (!v) return;
    const at = ago(minutes);
    const refusal = patch.refusals?.[0];
    if (refusal) v.history.push({ kind: "bed_refused", at: refusal.at, by: "demo-h4", byName: refusal.byName, destination: refusal.nom, reason: refusal.reason });
    v.history.push(event(state === "asked" ? "bed_asked" : "bed_reserved", minutes, OPERATIONS, { destination: to.nom }));
    Object.assign(v, patch, {
      bed: { ...to, state, at, by: OPERATIONS.username, byName: OPERATIONS.name, ...(state === "reserved" ? { answeredAt: at } : {}) },
      updatedAt: at,
    });
  };
  ask(waiting("TP-1", "red"), hospital("H2"), 9, "asked", {
    military: true,
    specialty: "orthopedie",
    refusals: [{ ...hospital("H4"), reason: "Bloc d'orthopédie saturé jusqu'à ce soir.", at: ago(10), byName: "Cne. Y. Fadili" }],
  });
  ask(waiting("TP-1", "yellow"), AMIZMIZ, 6, "asked", { specialty: "chirurgie" });
  ask(waiting("TP-2", "yellow"), hospital("HC073"), 5, "reserved", { specialty: "orthopedie" });

  return { points, victims, pointSeq: POINTS.length, victimSeq: victims.length };
}

/**
 * Retire la démonstration ; rend le nombre de points et de fiches retirés.
 * Un point de démonstration où un opérateur a enregistré une victime reste :
 * il devient un point comme les autres.
 */
export function withoutDemo(state: TriageState): { state: TriageState; points: number; victims: number } {
  const victims = state.victims.filter((v) => v.seeded !== true);
  const used = new Set(victims.map((v) => v.pointId));
  const points = state.points
    .filter((p) => p.seeded !== true || used.has(p.id))
    .map(({ seeded: _seeded, ...p }) => p);
  return {
    state: { ...state, points, victims },
    points: state.points.length - points.length,
    victims: state.victims.length - victims.length,
  };
}
