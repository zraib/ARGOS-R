// ============================================================================
// ARGOS — moteur de recommandation, Couche 1 (déterministe et explicable)
// MASTER_PLAN §6.17 : note les unités candidates pour un besoin via une somme
// pondérée de temps de trajet, adéquation des capacités, disponibilité
// opérationnelle et disponibilité, après application des filtres durs. Chaque
// sous-score est exposé pour que l'UI affiche la décomposition. Le moteur est
// consultatif — il n'assigne jamais rien de lui-même.
//
// Le temps de trajet approxime ici la matrice Valhalla par une distance de
// haversine et un profil routier d'urgence ; remplacer `etaMinutes` par un
// vrai appel de matrice plus tard.
// ============================================================================

import { whatAsked, type DispatchNeed } from "@/lib/data/dispatch";
import { fold } from "@/lib/roster";
import type { Incident, IncidentType, Unit } from "@/lib/types";

export type Capability = NonNullable<Unit["capabilities"]>[number];

/**
 * Capacités requises par type d'incident (dures + souples).
 *
 * Le catalogue des types est PARAMÉTRABLE (l'API en sert de nouveaux, créés
 * depuis /parametres) : cette table ne peut donc pas prétendre être exhaustive.
 * Ne jamais l'indexer directement — passer par `capsFor()`, qui rend un
 * profil de repli pour les types qu'elle ne connaît pas. Un `Record` indexé
 * par une chaîne libre ment au typage : l'accès rendait `undefined` sans que
 * TypeScript le signale, et la page Répartition plantait sur tout incident
 * d'un type absent d'ici.
 */
export const REQUIRED_CAPS: Record<string, Capability[]> = {
  earthquake: ["sar", "genie", "medical"],
  flood: ["hydraulique", "sar", "genie"],
  wildfire: ["sar", "logistique", "eau"],
  landslide: ["genie", "sar"],
  epidemic: ["medical", "logistique"],
  industrial: ["nrbc", "medical"],
  // Types du catalogue fourni restés sans profil : un incident déclaré sous
  // l'un d'eux n'était pas « sans exigence », il faisait planter la reco.
  tsunami: ["sar", "medical", "logistique"],
  storm: ["sar", "genie", "transmissions"],
  coldwave: ["logistique", "medical"],
  drought: ["eau", "logistique"],
  building_collapse: ["sar", "genie", "medical"],
  road_accident: ["medical", "sar"],
  maritime: ["sar", "aeroporte", "medical"],
  // NRBC : la décontamination est une capacité DURE — une unité qui ne l'a
  // pas est écartée d'office, quel que soit son temps de trajet.
  nrbc: ["nrbc", "medical"],
};

/**
 * Profil de repli pour un type inconnu du moteur (type créé par un
 * administrateur). Volontairement générique et SANS capacité dure : on ne
 * peut pas deviner l'exigence, et une capacité dure inventée écarterait à
 * tort des unités. Le moteur reste consultatif — l'opérateur tranche.
 */
const FALLBACK_CAPS: Capability[] = ["sar", "medical", "logistique"];

/** Capacités requises pour un type d'incident, repli compris. */
export function capsFor(type: IncidentType): Capability[] {
  return REQUIRED_CAPS[type] ?? FALLBACK_CAPS;
}

/**
 * Ce que réclame la NATURE d'un besoin : des groupes électrogènes demandent une
 * unité logistique, que l'incident soit un séisme ou une crue. Un besoin
 * d'« unités » garde le profil de l'incident.
 */
const KIND_CAPS: Record<Exclude<DispatchNeed["kind"], "unit">, Capability[]> = {
  logistics: ["logistique", "eau"],
  shelter: ["logistique", "eau"],
  medical: ["medical"],
  evac: ["medical", "aeroporte"],
};

/** Les mots qui nomment une capacité, sans accents, par leur début : « engins », « pompage », « sauveteurs ». */
const CAP_WORDS: Record<Capability, readonly string[]> = {
  sar: ["sauvet", "recherch", "cynophil", "decombr", "enseveli", "rescue", "search", "انقاذ", "بحث"],
  genie: ["genie", "engin", "bulldozer", "pelle", "piste", "rouvrir", "deblai", "deblay", "terrass", "هندس", "جراف"],
  hydraulique: ["hydraul", "pomp", "digue", "pump", "ضخ"],
  medical: ["medec", "medic", "infirm", "soin", "sanitair", "chirurg", "doctor", "nurse", "طب"],
  logistique: ["logisti", "camion", "transport", "ravitaill", "vivre", "electrogen", "tente", "truck", "supply", "لوجست", "شاحن"],
  nrbc: ["nrbc", "cbrn", "decontamin", "chimiq"],
  aeroporte: ["helico", "aeroport", "airlift", "مروحي"],
  eau: ["eau", "potab", "citerne", "water", "ماء", "مياه"],
  transmissions: ["transmission", "radio", "telecom", "اتصال"],
};

/** Les capacités que la demande nomme elle-même : des engins du génie ne se demandent pas à un groupe sanitaire. */
export function capsNamed(label: string): Capability[] {
  const words = fold(whatAsked(label)).split(/[^\p{L}\d]+/u);
  return CAPABILITIES.filter((cap) => CAP_WORDS[cap].some((start) => words.some((w) => w.replace(/^ال/, "").startsWith(start))));
}

/**
 * Capacités requises pour un besoin de la file : celles que la demande nomme,
 * sinon celles de sa nature. Soigner ou évacuer garde les siennes, et sous
 * contamination la capacité dure.
 */
export function capsForNeed(kind: DispatchNeed["kind"], type: IncidentType, label = ""): Capability[] {
  const named = kind === "medical" || kind === "evac" ? [] : capsNamed(label);
  if (named.length > 0) return named;
  if (kind === "unit") return capsFor(type);
  const hard = kind === "medical" || kind === "evac" ? capsFor(type).filter((c) => HARD_CAPS.includes(c)) : [];
  return [...hard, ...KIND_CAPS[kind]];
}

export const CAP_LABELS: Record<Capability, string> = {
  sar: "Recherche & sauvetage",
  genie: "Génie",
  hydraulique: "Hydraulique",
  medical: "Médical",
  logistique: "Logistique",
  nrbc: "NRBC",
  aeroporte: "Aéroporté",
  eau: "Eau / potabilisation",
  transmissions: "Transmissions",
};

/** Toutes les capacités, dans l'ordre où les écrans les présentent. */
export const CAPABILITIES = Object.keys(CAP_LABELS) as Capability[];

/** Capacités qui, si requises, écartent d'office les unités qui en manquent. */
const HARD_CAPS: Capability[] = ["nrbc"];

/** Poids par défaut (configurables par le Super Admin par type d'incident en prod). */
export const DEFAULT_WEIGHTS = { travel: 0.35, capability: 0.3, readiness: 0.15, availability: 0.2 };
export type Weights = typeof DEFAULT_WEIGHTS;

const ETA_MAX = 360; // minutes; ETAs beyond this score ~0 on travel

export function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Profil routier d'urgence : distance à vol d'oiseau × facteur de détour à ~55 km/h. */
export function etaMinutes(from: [number, number], to: [number, number]): number {
  const km = haversineKm(from, to) * 1.3;
  return Math.round((km / 55) * 60);
}

const AVAIL_SCORE: Record<Unit["dispo"], number> = { ready: 100, standby: 65, deployed: 35 };

export interface Suggestion {
  unit: Unit;
  score: number;
  etaMin: number;
  capMatched: number;
  capRequired: number;
  matchedCaps: Capability[];
  missingCaps: Capability[];
  breakdown: { travel: number; capability: number; readiness: number; availability: number };
  excluded: boolean;
  /** La capacité dure qui manque, ou « non déclarées » si l'unité n'a rien déclaré. */
  exclusion?: Capability | "undeclared";
}

export interface Need {
  target: [number, number];
  type: IncidentType;
  label: string;
  /** Les capacités demandées, quand la nature du besoin les dit ; sinon celles du type d'incident. */
  caps?: Capability[];
}

/** Ce qu'un besoin réclame d'une unité. */
export const requiredCapsOf = (need: Need): Capability[] => need.caps ?? capsFor(need.type);

export function needFromIncident(inc: Incident): Need {
  return { target: inc.ll, type: inc.type, label: `${inc.id} — ${inc.titre}` };
}

/**
 * Classe les unités pour un besoin. Les unités écartées (filtre dur) sont en
 * dernier avec un motif ; les autres sont triées par score total décroissant.
 */
export function recommend(
  need: Need,
  units: Unit[],
  opts: { weights?: Weights; engagedUnitIds?: Set<string> } = {},
): Suggestion[] {
  const raw = opts.weights ?? DEFAULT_WEIGHTS;
  // Normalisation des poids (somme = 1) : le score reste sur 0–100 quelles que
  // soient les valeurs des curseurs du mode simulation.
  const sum = raw.travel + raw.capability + raw.readiness + raw.availability || 1;
  const w: Weights = { travel: raw.travel / sum, capability: raw.capability / sum, readiness: raw.readiness / sum, availability: raw.availability / sum };
  const engaged = opts.engagedUnitIds ?? new Set<string>();
  const required = requiredCapsOf(need);
  const hardNeeded = required.filter((c) => HARD_CAPS.includes(c));

  const suggestions: Suggestion[] = units.map((u) => {
    const caps = u.capabilities ?? [];
    const matchedCaps = required.filter((c) => caps.includes(c));
    const missingCaps = required.filter((c) => !caps.includes(c));

    const etaMin = etaMinutes(u.ll, need.target);
    const travel = Math.round(Math.max(0, Math.min(1, 1 - etaMin / ETA_MAX)) * 100);
    const capability = Math.round((matchedCaps.length / required.length) * 100);
    const readiness = u.readiness;
    let availability = AVAIL_SCORE[u.dispo];
    if (engaged.has(u.id)) availability = Math.round(availability * 0.4); // pénalité de charge courante

    const breakdown = { travel, capability, readiness, availability };
    const score = Math.round(w.travel * travel + w.capability * capability + w.readiness * readiness + w.availability * availability);

    // Filtre dur : une capacité dure requise que l'unité n'a pas la disqualifie.
    const missingHard = hardNeeded.filter((c) => !caps.includes(c));
    const excluded = missingHard.length > 0;

    return {
      unit: u,
      score: excluded ? 0 : score,
      etaMin,
      capMatched: matchedCaps.length,
      capRequired: required.length,
      matchedCaps,
      missingCaps,
      breakdown,
      excluded,
      exclusion: !excluded ? undefined : u.capabilities?.length ? missingHard[0] : "undeclared",
    };
  });

  return suggestions.sort((a, b) => {
    if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
    // Proche et disponible ne suffit pas : qui ne sait rien faire de ce qui est demandé passe après.
    if ((a.capMatched === 0) !== (b.capMatched === 0)) return a.capMatched === 0 ? 1 : -1;
    return b.score - a.score;
  });
}
