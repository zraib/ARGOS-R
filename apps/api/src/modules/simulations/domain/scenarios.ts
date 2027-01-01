// ============================================================================
// IRIS — le registre des scénarios : ce que la station a joué, et ce qu'elle
// en a retenu
//
// Règles pures, sans NestJS ni stockage (ADR 0100).
//
// Un scénario dit QUATRE choses : ce qu'on suppose (l'aléa, le lieu, les
// paramètres du modèle, le bilan posé), ce que le modèle en dit (zones, points
// atteints, chiffres), ce qui manquerait (l'épreuve des moyens, recalculée à
// chaque lecture, jamais enregistrée) et ce qu'on en retient (la leçon écrite).
//
// Son cycle dit où en est le travail : brouillon → calculé → exploité →
// archivé. Un scénario sans résultat ne s'exploite pas.
//
// UN BILAN NE SE CALCULE PAS, IL SE POSE. Le modèle mesure une distance, une
// heure d'arrivée, une intensité, une population exposée. Il ne dit pas combien
// de blessés : aucun modèle publié ne le donne pour le bâti marocain. L'auteur
// l'écrit, et la fiche montre à côté ce qui, lui, est mesuré.
// ============================================================================

import { REGIONS } from "@/shared/regions";

/** Les cinq aléas qu'un scénario sait jouer. */
export const SCENARIO_HAZARDS = ["quake", "plume", "fire", "flood", "tsunami"] as const;
export type ScenarioHazard = (typeof SCENARIO_HAZARDS)[number];

/** Où en est le scénario. */
export const SCENARIO_STATUSES = ["draft", "computed", "used", "archived"] as const;
export type ScenarioStatus = (typeof SCENARIO_STATUSES)[number];

/**
 * Le modèle qui produit les chiffres d'un résultat. Écrit dans la fiche : un
 * chiffre sans son modèle ne se vérifie pas.
 */
export const SCENARIO_MODELS = ["atp45", "erg", "allen-2012", "bakun-wentworth", "rothermel", "front", "inertial", "runoff", "okada-swe"] as const;
export type ScenarioModel = (typeof SCENARIO_MODELS)[number];

/** Les modèles qu'un aléa accepte ; le premier est celui par défaut. */
export const MODELS_OF: Readonly<Record<ScenarioHazard, readonly ScenarioModel[]>> = {
  // Intensité selon la magnitude et la distance au foyer (Allen, Wald et Worden 2012 ; ADR 0104). `bakun-wentworth` : le modèle d'avant, gardé pour lire les fiches qu'il a calculées.
  quake: ["allen-2012", "bakun-wentworth"],
  plume: ["atp45", "erg"],
  // Vitesse de Rothermel (1972) sur le relief, par le temps minimal de parcours (ADR 0102). `front` : le modèle d'avant, gardé pour lire les fiches qu'il a calculées.
  fire: ["rothermel", "front"],
  // Onde inertielle locale (Bates, Horritt et Fewtrell 2010) sur le relief, danger par hauteur et vitesse (ADR 0103). `runoff` : le modèle d'avant, gardé pour lire les fiches qu'il a calculées.
  flood: ["inertial", "runoff"],
  // Déformation du fond (Okada 1985), puis ondes longues sur la bathymétrie (ADR 0101).
  tsunami: ["okada-swe"],
};

/**
 * Les modèles qu'un aléa emploie aujourd'hui : le premier de sa liste, les
 * suivants ne servant qu'à lire les fiches qu'ils ont calculées. Le panache
 * fait exception : ses deux référentiels se tracent ensemble, et la fiche
 * enregistre celui qu'on retient (ADR 0105).
 */
export const currentModels = (hazard: ScenarioHazard): readonly ScenarioModel[] => (hazard === "plume" ? MODELS_OF.plume : MODELS_OF[hazard].slice(0, 1));

/**
 * Les combustibles d'un feu : dix des treize lits normalisés (Anderson 1982),
 * ceux de la forêt méditerranéenne. Le poste en tient les valeurs.
 */
export const FUEL_KINDS = ["grass", "savanna", "crops", "scrub", "matorral", "maquis", "understory", "litter", "litter_loose", "forest"] as const;
export type FuelKind = (typeof FUEL_KINDS)[number];

/**
 * Ampleur d'un déversement, au sens du guide ERG 2024 : petit (un fût, une
 * bouteille, une petite fuite) ou grand (une citerne, plusieurs colis). C'est
 * elle, et non une masse, que la table des distances demande (ADR 0105).
 */
export const SPILL_KINDS = ["small", "large"] as const;
export type SpillKind = (typeof SPILL_KINDS)[number];

/** D'où vient l'eau d'une crue simulée. */
export const FLOOD_SOURCES = ["river", "lake", "dam"] as const;
export type FloodSource = (typeof FLOOD_SOURCES)[number];

/**
 * La source d'un tsunami : une des failles du golfe de Cadix dont la géométrie
 * est publiée (Omira et al. 2009, NHESS 9, 1327), ou un séisme libre.
 * `hsf` Fer à cheval, `mpf` Marquês de Pombal, `gbf` banc de Gorringe,
 * `pbf` banc de Portimão, `cwf` prisme de Cadix.
 */
export const TSUNAMI_FAULTS = ["hsf", "mpf", "gbf", "pbf", "cwf", "custom"] as const;
export type TsunamiFault = (typeof TSUNAMI_FAULTS)[number];

/** Comment la faille d'un séisme libre a joué : inverse, normale, décrochement. */
export const FAULT_MECHANISMS = ["reverse", "normal", "strike"] as const;
export type FaultMechanism = (typeof FAULT_MECHANISMS)[number];

/** Le lieu du scénario : le point, et la province qui le porte. */
export interface ScenarioPlace {
  /** Ce qu'on en dit en clair (« Barrage Lalla Takerkoust »). */
  label: string;
  province: string;
  region: string;
  /** [lng, lat] */
  ll: [number, number];
}

/**
 * Le bilan POSÉ par l'auteur : ce que le scénario demande à la station.
 * `urgent` est compris dans `injured` (urgences absolues, triage rouge).
 */
export interface ScenarioToll {
  injured: number;
  urgent: number;
  dead: number;
  /** Personnes à héberger. */
  sheltered: number;
  /** Unités à engager, telles que l'auteur les estime. */
  units: number;
}

export const EMPTY_TOLL: ScenarioToll = { injured: 0, urgent: 0, dead: 0, sheltered: 0, units: 0 };

/**
 * Les paramètres du modèle, à plat. Chaque aléa exige les siens (voir
 * `requiredParams`) ; les autres sont absents, jamais à zéro.
 */
export interface ScenarioParams {
  // --- séisme ---
  magnitude?: number;
  depthKm?: number;
  /**
   * De nuit. Pour un séisme, les gens sont chez eux : l'exposition change, pas
   * le calcul. Pour un panache, l'air est stable et le nuage porte plus loin :
   * la table des distances a une colonne pour la nuit.
   */
  night?: boolean;
  // --- panache ---
  /** Fiche de la bibliothèque des substances, quand elle en vient : c'est elle qui donne les distances de l'ERG. */
  substanceId?: string;
  substanceName?: string;
  spill?: SpillKind;
  // --- panache, feu ---
  windKmh?: number;
  /** Direction D'OÙ vient le vent, en degrés (0 = nord). */
  windFromDeg?: number;
  // --- feu ---
  fuel?: FuelKind;
  tempC?: number;
  humidityPct?: number;
  /** Eau dans la végétation vivante (% de la masse sèche). */
  livePct?: number;
  // --- crue ---
  source?: FloodSource;
  /** Crue de rivière : débit de pointe (m³/s). */
  flow?: number;
  /** Crue de rivière, déversement : le temps que dure l'apport (heures). */
  durationH?: number;
  /** Déversement, rupture de barrage : le volume relâché (hm³, millions de m³). */
  volumeHm3?: number;
  /** Rupture de barrage : la hauteur d'eau derrière l'ouvrage (m). */
  damHeightM?: number;
  // --- tsunami ---
  /** La faille qui rompt ; `custom` : un séisme libre, décrit par ce qui suit. */
  fault?: TsunamiFault;
  mechanism?: FaultMechanism;
  /** Azimut de la faille (degrés, 0 = nord) ; elle plonge à droite de cet azimut. */
  strikeDeg?: number;
  /** Pendage du plan de faille (degrés sous l'horizontale). */
  dipDeg?: number;
  /** Profondeur du haut de la faille sous le fond de la mer (km). */
  topKm?: number;
  /** L'épicentre d'un séisme libre. */
  srcLng?: number;
  srcLat?: number;
  // --- feu, crue, tsunami ---
  horizonH?: number;
}

/**
 * Les unités qu'un chiffre peut porter. Une liste fermée : l'écran les écrit
 * dans sa langue, et un poste ne peut pas y glisser un texte libre.
 * `ems` : une intensité sur l'échelle EMS-98 ; `hm3` : des millions de m³ ;
 * `m3s` : un débit en m³/s ; `""` : un nombre sans unité.
 */
export const FIGURE_UNITS = ["", "km", "km2", "m", "min", "h", "deg", "kmh", "people", "provinces", "ems", "hm3", "m3s"] as const;
export type FigureUnit = (typeof FIGURE_UNITS)[number];

/** Un chiffre du résultat : sa clé (l'écran l'écrit dans sa langue), sa valeur, son unité. */
export interface ScenarioFigure {
  /** En minuscules et tirets bas : `radius_vii`, `flooded_km2`. */
  key: string;
  value: number;
  unit: FigureUnit;
}

export type ReachKind = "hospital" | "unit" | "shelter" | "city" | "province";

/** Ce que le phénomène atteint : quoi, et au bout de combien de temps. */
export interface ScenarioReach {
  kind: ReachKind;
  id: string;
  name: string;
  /** Minutes après le départ ; `null` quand le modèle ne date pas son effet (intensité d'un séisme). */
  minutes: number | null;
  /** La valeur atteinte alors, avec son unité (lame d'eau, intensité, distance). */
  value?: number;
  unit?: FigureUnit;
}

/** Un contour du phénomène, simplifié pour la fiche. */
export interface ScenarioZone {
  /** « danger », « protection », « vigilance », « flooded », « burnt ». */
  key: string;
  /** Anneau fermé [lng, lat]. */
  ring: [number, number][];
  km2?: number;
}

/** Le résultat enregistré d'un calcul. */
export interface ScenarioResult {
  /** Horodatage serveur (ISO 8601). */
  at: string;
  by: string;
  byName: string;
  model: ScenarioModel;
  figures: ScenarioFigure[];
  reached: ScenarioReach[];
  zones: ScenarioZone[];
  /** Population exposée, quand le modèle sait la dire ; `null` sinon. */
  exposed: number | null;
}

/** Ce que le scénario a fait écrire. */
export interface ScenarioLink {
  kind: "plan" | "exercise";
  id: string;
  label: string;
}

/** La leçon écrite à la fin. */
export interface ScenarioLesson {
  text: string;
  at: string;
  by: string;
  byName: string;
}

/** Qui agit : le compte de la session, jamais un nom saisi dans la requête. */
export interface ScenarioActor {
  username: string;
  /** Nom affiché au moment du geste (grade et nom). */
  name: string;
}

export type ScenarioEventKind = "created" | "edited" | "computed" | "lesson" | "status" | "linked";
export const SCENARIO_EVENT_KINDS: readonly ScenarioEventKind[] = ["created", "edited", "computed", "lesson", "status", "linked"];

/** Champs du contenu d'un scénario. */
export type ScenarioField = "name" | "hazard" | "place" | "params" | "toll" | "note";
export const SCENARIO_FIELDS: readonly ScenarioField[] = ["name", "hazard", "place", "params", "toll", "note"];

/** Un geste sur le scénario. */
export interface ScenarioEvent {
  kind: ScenarioEventKind;
  at: string;
  by: string;
  byName: string;
  status?: ScenarioStatus;
  fields?: ScenarioField[];
  model?: ScenarioModel;
  /** Ce qui a été relié (leçon mise en acte). */
  link?: ScenarioLink;
}

/** Un scénario du registre. */
export interface Scenario {
  /** « SIM-<n> », attribué par le serveur. */
  id: string;
  name: string;
  hazard: ScenarioHazard;
  place: ScenarioPlace;
  params: ScenarioParams;
  /** Le bilan posé par l'auteur. */
  toll: ScenarioToll;
  /** Note libre : l'intention du scénario, sa source, l'exercice visé. */
  note: string;
  status: ScenarioStatus;
  /** Le dernier résultat enregistré ; `null` tant qu'il n'a pas été calculé. */
  result: ScenarioResult | null;
  lesson: ScenarioLesson | null;
  links: ScenarioLink[];
  /** État d'avant l'archivage, pour y revenir. */
  before?: ScenarioStatus;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  updatedAt: string;
  history: ScenarioEvent[];
  /** Vient du jeu de démonstration. */
  seeded?: boolean;
}

export interface ScenariosState {
  scenarios: Scenario[];
  /** Dernier numéro attribué. */
  seq: number;
}

/**
 * Ce qu'une écriture apporte. Les champs du lieu sont lus tels qu'ils arrivent
 * (la province et la région se déduisent du point) : le domaine les nettoie.
 */
export interface ScenarioInput {
  name: string;
  hazard: ScenarioHazard;
  place: { label?: string; province?: string; region?: string; ll: [number, number] };
  params: ScenarioParams;
  toll: ScenarioToll;
  note?: string;
}

/** Ce qu'un calcul rend, tel qu'on l'enregistre. */
export interface ResultInput {
  model: ScenarioModel;
  figures: readonly ScenarioFigure[];
  reached: readonly (Omit<ScenarioReach, "minutes"> & { minutes?: number | null })[];
  zones: readonly ScenarioZone[];
  exposed?: number | null;
}

export const SCENARIO_LIMITS = {
  nameChars: 80,
  placeChars: 80,
  noteChars: 600,
  lessonChars: 1200,
  figures: 16,
  reached: 80,
  zones: 8,
  ringPoints: 200,
  links: 12,
  history: 50,
  /** Bornes du bilan posé : au-delà, c'est une faute de frappe. */
  toll: 200_000,
  horizonH: 48,
} as const;

export function emptyScenariosState(): ScenariosState {
  return { scenarios: [], seq: 0 };
}

/** La saisie est refusée (forme, borne, paramètre manquant). */
export class ScenarioValidationError extends Error {}
/** Le scénario n'existe pas. */
export class ScenarioNotFoundError extends Error {}
/** Le geste ne va pas avec l'état du scénario. */
export class ScenarioStateError extends Error {}

// ---------------------------------------------------------------------------
// Ce que chaque aléa exige
// ---------------------------------------------------------------------------

/** Les paramètres sans lesquels le modèle de cet aléa ne calcule rien. */
export const requiredParams = (hazard: ScenarioHazard): readonly (keyof ScenarioParams)[] => {
  switch (hazard) {
    case "quake":
      return ["magnitude", "depthKm"];
    case "plume":
      return ["spill", "windKmh", "windFromDeg"];
    case "fire":
      return ["fuel", "windKmh", "windFromDeg", "horizonH"];
    case "flood":
      return ["source", "horizonH"];
    case "tsunami":
      return ["fault", "horizonH"];
  }
};

/** Ce qui décrit un séisme libre ; une faille connue porte déjà tout cela. */
const FREE_QUAKE: readonly (keyof ScenarioParams)[] = ["magnitude", "mechanism", "strikeDeg", "dipDeg", "topKm", "srcLng", "srcLat"];
/** Un tsunami se joue sur quelques heures : au-delà, l'onde a quitté la grille. */
export const TSUNAMI_BOUNDS = { magnitude: [6, 9], horizonH: [1, 8] } as const;
/**
 * Un séisme se joue là où son équation a été ajustée : magnitudes 5,0 à 7,9.
 * Le foyer ne monte pas au-dessus de 5 km, comme dans la veille.
 */
export const QUAKE_BOUNDS = { magnitude: [5, 7.9], depthKm: [5, 200] } as const;
/** Un feu se joue sur une journée au plus : au-delà, il a quitté le relief chargé. */
export const FIRE_HORIZON_H = [1, 24] as const;
/** Ce qui décrit l'eau d'une crue, selon sa source ; le reste ne va pas avec elle. */
const FLOOD_KEYS: readonly (keyof ScenarioParams)[] = ["flow", "durationH", "volumeHm3", "damHeightM"];
/**
 * Ce que chaque source exige. Une crue de rivière : sa pointe et sa durée. Un
 * déversement (lac, évacuateur, lâcher) : un volume et le temps qu'il met à
 * partir. Une rupture de barrage : le volume retenu et la hauteur d'eau, dont
 * la brèche tire son débit.
 */
export const FLOOD_NEEDS: Readonly<Record<FloodSource, readonly (keyof ScenarioParams)[]>> = {
  river: ["flow", "durationH"],
  lake: ["volumeHm3", "durationH"],
  dam: ["volumeHm3", "damHeightM"],
};

/** Bornes d'un paramètre : hors de là, ce n'est plus un scénario, c'est une erreur de saisie. */
const BOUNDS: Partial<Record<keyof ScenarioParams, readonly [number, number]>> = {
  magnitude: [3, 9],
  depthKm: [0, 200],
  windKmh: [0, 200],
  windFromDeg: [0, 359],
  tempC: [-20, 55],
  humidityPct: [0, 100],
  livePct: [30, 300],
  flow: [1, 20_000],
  durationH: [1, 72],
  volumeHm3: [0.1, 5_000],
  damHeightM: [5, 250],
  horizonH: [1, SCENARIO_LIMITS.horizonH],
  strikeDeg: [0, 359],
  dipDeg: [5, 90],
  topKm: [0, 50],
  srcLng: [-180, 180],
  srcLat: [-90, 90],
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Le texte d'un champ : espaces repliés, coupé à sa longueur. */
function clean(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Un bilan posé hors de toute fiche, pour une épreuve des moyens (ADR 0107) :
 * les mêmes règles que celui d'un scénario, et une région connue.
 */
export function trialQuestion(raw: { region?: unknown; toll?: unknown }): { region: string; toll: ScenarioToll } {
  const region = clean(raw.region, 60);
  if (!(REGIONS as readonly string[]).includes(region)) throw new ScenarioValidationError("Région inconnue.");
  return { region, toll: wholeToll(raw.toll) };
}

function wholeToll(raw: unknown): ScenarioToll {
  const r = (raw ?? {}) as Partial<Record<keyof ScenarioToll, unknown>>;
  const one = (v: unknown): number => {
    if (v === undefined || v === null || v === "") return 0;
    if (!isNum(v) || v < 0 || v > SCENARIO_LIMITS.toll) throw new ScenarioValidationError("Bilan hors bornes.");
    return Math.round(v);
  };
  const toll: ScenarioToll = { injured: one(r.injured), urgent: one(r.urgent), dead: one(r.dead), sheltered: one(r.sheltered), units: one(r.units) };
  if (toll.units > 500) throw new ScenarioValidationError("Bilan hors bornes.");
  if (toll.urgent > toll.injured) throw new ScenarioValidationError("Les urgences absolues sont comprises dans les blessés.");
  return toll;
}

/** Les paramètres nettoyés : ceux de l'aléa, dans leurs bornes, les autres écartés. */
export function cleanParams(hazard: ScenarioHazard, raw: ScenarioParams): ScenarioParams {
  const keys = new Set<keyof ScenarioParams>([...requiredParams(hazard), ...optionalParams(hazard)]);
  const out: ScenarioParams = {};
  for (const key of keys) {
    const value = raw[key];
    if (value === undefined || value === null || value === "") continue;
    if (key === "night") out.night = value === true;
    else if (key === "spill") out.spill = pick(value, SPILL_KINDS, "Ampleur du déversement inconnue.");
    else if (key === "source") out.source = pick(value, FLOOD_SOURCES, "Source de la crue inconnue.");
    else if (key === "fault") out.fault = pick(value, TSUNAMI_FAULTS, "Faille du tsunami inconnue.");
    else if (key === "mechanism") out.mechanism = pick(value, FAULT_MECHANISMS, "Mécanisme de la faille inconnu.");
    else if (key === "fuel") out.fuel = pick(value, FUEL_KINDS, "Combustible du feu inconnu.");
    else if (key === "substanceId" || key === "substanceName") out[key] = clean(value, 80);
    else {
      if (!isNum(value)) throw new ScenarioValidationError(`Paramètre « ${key} » : un nombre est attendu.`);
      const bound = BOUNDS[key];
      if (bound && (value < bound[0] || value > bound[1])) throw new ScenarioValidationError(`Paramètre « ${key} » hors bornes (${bound[0]} à ${bound[1]}).`);
      // Une position garde ses décimales : un centième de degré, c'est un kilomètre.
      if (key === "srcLng" || key === "srcLat") out[key] = Math.round(value * 1e4) / 1e4;
      else out[key] = Math.round(value * 100) / 100;
    }
  }
  for (const key of requiredParams(hazard)) {
    if (out[key] === undefined) throw new ScenarioValidationError(`Paramètre « ${key} » manquant pour cet aléa.`);
  }
  if (hazard === "tsunami") return tsunamiParams(out);
  if (hazard === "flood") return floodParams(out);
  if (hazard === "quake") return quakeParams(out);
  if (hazard === "fire" && ((out.horizonH ?? 0) < FIRE_HORIZON_H[0] || (out.horizonH ?? 0) > FIRE_HORIZON_H[1])) {
    throw new ScenarioValidationError(`Feu : une durée de ${FIRE_HORIZON_H[0]} à ${FIRE_HORIZON_H[1]} heures est attendue.`);
  }
  return out;
}

/** Un séisme reste dans ce que son équation sait dire. */
function quakeParams(out: ScenarioParams): ScenarioParams {
  const [m0, m1] = QUAKE_BOUNDS.magnitude;
  if ((out.magnitude ?? 0) < m0 || (out.magnitude ?? 0) > m1) throw new ScenarioValidationError(`Séisme : une magnitude de ${m0} à ${m1} est attendue.`);
  const [d0, d1] = QUAKE_BOUNDS.depthKm;
  if ((out.depthKm ?? 0) < d0 || (out.depthKm ?? 0) > d1) throw new ScenarioValidationError(`Séisme : une profondeur de ${d0} à ${d1} km est attendue.`);
  return out;
}

/**
 * Un séisme écrit avant l'ADR 0104 pouvait sortir de ces bornes. Il se relit
 * ramené à la borne la plus proche : la fiche reste, et dit ce qu'elle joue.
 */
export function legacyQuake(raw: ScenarioParams): ScenarioParams {
  const within = (v: unknown, [lo, hi]: readonly [number, number]) => (isNum(v) ? Math.min(hi, Math.max(lo, v)) : v);
  return { ...raw, magnitude: within(raw.magnitude, QUAKE_BOUNDS.magnitude) as number, depthKm: within(raw.depthKm, QUAKE_BOUNDS.depthKm) as number };
}

/**
 * Un tsunami part d'une faille connue, qui porte sa géométrie, ou d'un séisme
 * libre, qu'il faut alors décrire en entier. Ce qui décrit un séisme libre ne
 * reste pas sur la fiche d'une faille connue : on croirait qu'il a servi.
 */
function tsunamiParams(out: ScenarioParams): ScenarioParams {
  const [h0, h1] = TSUNAMI_BOUNDS.horizonH;
  if ((out.horizonH ?? 0) < h0 || (out.horizonH ?? 0) > h1) throw new ScenarioValidationError(`Tsunami : une durée de ${h0} à ${h1} heures est attendue.`);
  if (out.fault !== "custom") {
    for (const key of FREE_QUAKE) delete out[key];
    return out;
  }
  for (const key of FREE_QUAKE) {
    if (out[key] === undefined) throw new ScenarioValidationError(`Paramètre « ${key} » manquant pour un séisme libre.`);
  }
  const [m0, m1] = TSUNAMI_BOUNDS.magnitude;
  if ((out.magnitude ?? 0) < m0 || (out.magnitude ?? 0) > m1) throw new ScenarioValidationError(`Tsunami : une magnitude de ${m0} à ${m1} est attendue.`);
  return out;
}

/**
 * Une crue écrite avant l'ADR 0103 ne portait qu'une source et un débit, tenu
 * toute la durée jouée. Elle se relit dans les termes d'aujourd'hui, sans
 * changer ce qu'elle disait. Un lâcher de barrage ou un lac qui se vide à tant
 * de m³/s pendant tant d'heures, c'est un déversement de ce volume sur cette
 * durée ; une rivière en crue, c'est une crue de cette pointe sur cette durée.
 */
export function legacyFlood(raw: ScenarioParams): ScenarioParams {
  if (raw.durationH !== undefined || raw.volumeHm3 !== undefined || raw.damHeightM !== undefined) return raw;
  if (!isNum(raw.flow) || !isNum(raw.horizonH)) return raw;
  const within = (key: "durationH" | "volumeHm3", v: number) => Math.min(BOUNDS[key]![1], Math.max(BOUNDS[key]![0], v));
  const durationH = within("durationH", raw.horizonH);
  if (raw.source === "river") return { ...raw, durationH };
  // Une source que le registre ne connaît pas reste telle quelle : elle sera refusée.
  if (raw.source !== "dam" && raw.source !== "lake") return raw;
  return { source: "lake", volumeHm3: within("volumeHm3", (raw.flow * durationH * 3600) / 1e6), durationH, horizonH: raw.horizonH };
}

/**
 * Une crue porte ce que sa source exige, et rien d'autre : un débit de rivière
 * resté sur la fiche d'une rupture de barrage, on croirait qu'il a servi.
 */
function floodParams(out: ScenarioParams): ScenarioParams {
  const needs = FLOOD_NEEDS[out.source ?? "river"];
  for (const key of FLOOD_KEYS) {
    if (!needs.includes(key)) delete out[key];
  }
  for (const key of needs) {
    if (out[key] === undefined) throw new ScenarioValidationError(`Paramètre « ${key} » manquant pour cette source de crue.`);
  }
  return out;
}

/**
 * Au-dessous de quoi une quantité se relit « petit déversement » : l'ordre de
 * grandeur du fût de 208 litres par lequel l'ERG définit le petit déversement.
 */
export const SMALL_SPILL_KG = 200;

/**
 * Un panache écrit avant l'ADR 0105 donnait une masse et une nature de rejet,
 * que les gabarits n'ont jamais lues. Il se relit par l'ampleur que sa masse
 * désigne ; sans masse, le grand déversement, l'hypothèse prudente.
 */
export function legacyPlume(raw: ScenarioParams): ScenarioParams {
  if (raw.spill !== undefined) return raw;
  const kg = (raw as { quantityKg?: unknown }).quantityKg;
  return { ...raw, spill: isNum(kg) && kg <= SMALL_SPILL_KG ? "small" : "large" };
}

/** Une hypothèse écrite sous d'anciennes règles, relue dans celles d'aujourd'hui. */
function legacyParams(hazard: ScenarioHazard, raw: ScenarioParams): ScenarioParams {
  if (hazard === "flood") return legacyFlood(raw);
  if (hazard === "quake") return legacyQuake(raw);
  if (hazard === "plume") return legacyPlume(raw);
  return raw;
}

/** Ce que l'aléa accepte en plus de ce qu'il exige. */
function optionalParams(hazard: ScenarioHazard): readonly (keyof ScenarioParams)[] {
  switch (hazard) {
    case "quake":
      return ["night"];
    case "plume":
      return ["night", "substanceId", "substanceName"];
    case "fire":
      return ["tempC", "humidityPct", "livePct"];
    case "flood":
      return FLOOD_KEYS;
    case "tsunami":
      return FREE_QUAKE;
  }
}

function pick<T extends string>(value: unknown, allowed: readonly T[], message: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new ScenarioValidationError(message);
  return value as T;
}

function wholePlace(raw: unknown): ScenarioPlace {
  const p = (raw ?? {}) as Partial<Record<keyof ScenarioPlace, unknown>>;
  const ll = p.ll as unknown;
  if (!Array.isArray(ll) || ll.length !== 2 || !isNum(ll[0]) || !isNum(ll[1]) || Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90) {
    throw new ScenarioValidationError("Le scénario a besoin d'un point sur la carte.");
  }
  const province = clean(p.province, 60);
  if (!province) throw new ScenarioValidationError("Le scénario a besoin d'une province.");
  const region = clean(p.region, 60);
  if (!(REGIONS as readonly string[]).includes(region)) throw new ScenarioValidationError("Région inconnue.");
  return { label: clean(p.label, SCENARIO_LIMITS.placeChars) || province, province, region, ll: [ll[0], ll[1]] };
}

/** Le contenu d'une écriture une fois nettoyé : le lieu y est complet. */
export interface WholeScenario extends Omit<ScenarioInput, "place" | "note"> {
  place: ScenarioPlace;
  note: string;
}

/** Le contenu d'une écriture, nettoyé et borné. */
export function wholeInput(raw: ScenarioInput): WholeScenario {
  const name = clean(raw.name, SCENARIO_LIMITS.nameChars);
  if (name.length < 3) throw new ScenarioValidationError("Le scénario a besoin d'un nom.");
  const hazard = pick(raw.hazard, SCENARIO_HAZARDS, "Aléa inconnu.");
  return {
    name,
    hazard,
    place: wholePlace(raw.place),
    params: cleanParams(hazard, raw.params ?? {}),
    toll: wholeToll(raw.toll),
    note: clean(raw.note, SCENARIO_LIMITS.noteChars),
  };
}

// ---------------------------------------------------------------------------
// Les gestes
// ---------------------------------------------------------------------------

const note = (s: Scenario, event: ScenarioEvent): Scenario => ({ ...s, history: [...s.history, event].slice(-SCENARIO_LIMITS.history) });

function find(state: ScenariosState, id: string): Scenario {
  const found = state.scenarios.find((s) => s.id === id);
  if (!found) throw new ScenarioNotFoundError(`Scénario ${id} introuvable.`);
  return found;
}

function replace(state: ScenariosState, next: Scenario): ScenariosState {
  return { ...state, scenarios: state.scenarios.map((s) => (s.id === next.id ? next : s)) };
}

/** « SIM-014 » — le numéro suit le registre, jamais le nombre de fiches. */
export function scenarioId(seq: number): string {
  return `SIM-${String(seq).padStart(3, "0")}`;
}

export function scenarioNumber(id: string): number {
  const n = Number.parseInt(String(id).replace(/^SIM-/, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

export function createScenario(state: ScenariosState, raw: ScenarioInput, actor: ScenarioActor, at: string): ScenariosState {
  const input = wholeInput(raw);
  const seq = state.seq + 1;
  const scenario: Scenario = {
    id: scenarioId(seq),
    ...input,
    status: "draft",
    result: null,
    lesson: null,
    links: [],
    createdAt: at,
    createdBy: actor.username,
    createdByName: actor.name,
    updatedAt: at,
    history: [{ kind: "created", at, by: actor.username, byName: actor.name, status: "draft" }],
  };
  return { scenarios: [...state.scenarios, scenario], seq };
}

/** Ce qui a changé entre deux contenus. */
export function changedFields(before: Scenario, input: WholeScenario): ScenarioField[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const out: ScenarioField[] = [];
  if (before.name !== input.name) out.push("name");
  if (before.hazard !== input.hazard) out.push("hazard");
  if (!same(before.place, input.place)) out.push("place");
  if (!same(before.params, input.params)) out.push("params");
  if (!same(before.toll, input.toll)) out.push("toll");
  if (before.note !== input.note) out.push("note");
  return out;
}

/**
 * Modifier l'hypothèse. Un scénario archivé ne se modifie pas ; changer
 * l'hypothèse d'un scénario calculé RETIRE son résultat : des chiffres tenus
 * sous une autre hypothèse seraient un mensonge de fiche.
 */
export function editScenario(state: ScenariosState, id: string, raw: ScenarioInput, actor: ScenarioActor, at: string): ScenariosState {
  const before = find(state, id);
  if (before.status === "archived") throw new ScenarioStateError("Ce scénario est archivé : le rouvrir d'abord.");
  const input = wholeInput(raw);
  const fields = changedFields(before, input);
  if (fields.length === 0) throw new ScenarioValidationError("Rien n'a changé.");
  const hypothesisChanged = fields.some((f) => f === "hazard" || f === "place" || f === "params");
  const next: Scenario = {
    ...before,
    ...input,
    updatedAt: at,
    ...(hypothesisChanged && before.result ? { result: null, status: before.status === "used" ? "used" : "draft" } : {}),
  };
  return replace(state, note(next, { kind: "edited", at, by: actor.username, byName: actor.name, fields }));
}

/** Enregistrer le résultat d'un calcul : le scénario devient « calculé ». */
export function recordResult(state: ScenariosState, id: string, raw: ResultInput, actor: ScenarioActor, at: string): ScenariosState {
  const before = find(state, id);
  if (before.status === "archived") throw new ScenarioStateError("Ce scénario est archivé : le rouvrir d'abord.");
  const models = MODELS_OF[before.hazard];
  if (!models.includes(raw.model)) throw new ScenarioValidationError("Ce modèle ne va pas avec cet aléa.");
  const result: ScenarioResult = {
    at,
    by: actor.username,
    byName: actor.name,
    model: raw.model,
    figures: cleanFigures(raw.figures),
    reached: cleanReached(raw.reached),
    zones: cleanZones(raw.zones),
    exposed: isNum(raw.exposed) && raw.exposed >= 0 ? Math.round(raw.exposed) : null,
  };
  const next: Scenario = { ...before, result, status: before.status === "used" ? "used" : "computed", updatedAt: at };
  return replace(state, note(next, { kind: "computed", at, by: actor.username, byName: actor.name, model: raw.model, status: next.status }));
}

function cleanFigures(raw: readonly ScenarioFigure[]): ScenarioFigure[] {
  return (raw ?? []).slice(0, SCENARIO_LIMITS.figures).map((f) => {
    if (!isNum(f.value)) throw new ScenarioValidationError("Chiffre du résultat : un nombre est attendu.");
    const key = clean(f.key, 40);
    if (!/^[a-z][a-z0-9_]*$/.test(key)) throw new ScenarioValidationError("Chiffre du résultat : une clé en minuscules est attendue.");
    return { key, value: Math.round(f.value * 100) / 100, unit: pick(f.unit ?? "", FIGURE_UNITS, "Chiffre du résultat : unité inconnue.") };
  });
}

function cleanReached(raw: ResultInput["reached"]): ScenarioReach[] {
  const kinds: readonly ReachKind[] = ["hospital", "unit", "shelter", "city", "province"];
  return (raw ?? []).slice(0, SCENARIO_LIMITS.reached).map((r) => ({
    kind: pick(r.kind, kinds, "Nature de point atteint inconnue."),
    id: clean(r.id, 60),
    name: clean(r.name, 80),
    minutes: isNum(r.minutes) && r.minutes >= 0 ? Math.round(r.minutes) : null,
    ...(isNum(r.value) ? { value: Math.round(r.value * 100) / 100 } : {}),
    ...(r.unit ? { unit: pick(r.unit, FIGURE_UNITS, "Chiffre du résultat : unité inconnue.") } : {}),
  }));
}

function cleanZones(raw: readonly ScenarioZone[]): ScenarioZone[] {
  return (raw ?? []).slice(0, SCENARIO_LIMITS.zones).map((z) => {
    const ring = (Array.isArray(z.ring) ? z.ring : []).filter((p): p is [number, number] => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]));
    if (ring.length < 3) throw new ScenarioValidationError("Un contour demande au moins trois points.");
    return {
      key: clean(z.key, 24),
      ring: ring.slice(0, SCENARIO_LIMITS.ringPoints).map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5] as [number, number]),
      ...(isNum(z.km2) ? { km2: Math.round(z.km2 * 100) / 100 } : {}),
    };
  });
}

/** Écrire la leçon : le scénario devient « exploité ». Il lui faut un résultat. */
export function writeLesson(state: ScenariosState, id: string, text: string, actor: ScenarioActor, at: string): ScenariosState {
  const before = find(state, id);
  if (before.status === "archived") throw new ScenarioStateError("Ce scénario est archivé : le rouvrir d'abord.");
  if (!before.result) throw new ScenarioStateError("Un scénario s'exploite une fois calculé.");
  const clean_ = clean(text, SCENARIO_LIMITS.lessonChars);
  if (clean_.length < 3) throw new ScenarioValidationError("La leçon a besoin d'être écrite.");
  const next: Scenario = { ...before, lesson: { text: clean_, at, by: actor.username, byName: actor.name }, status: "used", updatedAt: at };
  return replace(state, note(next, { kind: "lesson", at, by: actor.username, byName: actor.name, status: "used" }));
}

/** Relier ce que la leçon a fait écrire : un plan, un exercice. */
export function linkScenario(state: ScenariosState, id: string, link: ScenarioLink, actor: ScenarioActor, at: string): ScenariosState {
  const before = find(state, id);
  const kinds: ScenarioLink["kind"][] = ["plan", "exercise"];
  const clean_: ScenarioLink = { kind: pick(link.kind, kinds, "Nature du lien inconnue."), id: clean(link.id, 40), label: clean(link.label, 80) };
  if (!clean_.id) throw new ScenarioValidationError("Le lien a besoin d'une référence.");
  if (before.links.some((l) => l.kind === clean_.kind && l.id === clean_.id)) return state;
  const next: Scenario = { ...before, links: [...before.links, clean_].slice(-SCENARIO_LIMITS.links), updatedAt: at };
  return replace(state, note(next, { kind: "linked", at, by: actor.username, byName: actor.name, link: clean_ }));
}

/**
 * Archiver un scénario, ou le rouvrir là où il en était. Les autres états se
 * prennent par le geste qui les produit (calculer, écrire la leçon) : un état
 * ne se décrète pas.
 */
export function setScenarioStatus(state: ScenariosState, id: string, to: unknown, actor: ScenarioActor, at: string): ScenariosState {
  const before = find(state, id);
  const status = pick(to, SCENARIO_STATUSES, "État inconnu.");
  if (status === before.status) throw new ScenarioStateError("Le scénario est déjà dans cet état.");
  if (status === "archived") {
    const next: Scenario = { ...before, status, before: before.status, updatedAt: at };
    return replace(state, note(next, { kind: "status", at, by: actor.username, byName: actor.name, status }));
  }
  if (before.status !== "archived") throw new ScenarioStateError("Cet état se prend par le geste qui le produit.");
  const back = naturalStatus(before);
  if (status !== back) throw new ScenarioStateError(`Ce scénario revient en « ${back} ».`);
  const next: Scenario = { ...before, status: back, updatedAt: at };
  delete next.before;
  return replace(state, note(next, { kind: "status", at, by: actor.username, byName: actor.name, status: back }));
}

/** L'état qu'un scénario reprend en sortant de l'archive : celui que son contenu justifie. */
export function naturalStatus(s: Pick<Scenario, "result" | "lesson" | "before">): ScenarioStatus {
  if (s.lesson && s.result) return "used";
  if (s.result) return "computed";
  return "draft";
}

export function removeScenario(state: ScenariosState, id: string): ScenariosState {
  find(state, id);
  return { ...state, scenarios: state.scenarios.filter((s) => s.id !== id) };
}

/** « SIM-014 · Séisme d'Al Haouz rejoué » — comme on le lit dans une main courante. */
export function scenarioLabel(s: Pick<Scenario, "id" | "name">): string {
  return `${s.id} · ${s.name}`;
}

/** Le registre, dans l'ordre de l'écran : le travail en cours d'abord, l'archive à la fin. */
const ORDER: Record<ScenarioStatus, number> = { computed: 0, draft: 1, used: 2, archived: 3 };
export function sortScenarios(scenarios: readonly Scenario[]): Scenario[] {
  return [...scenarios].sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.updatedAt.localeCompare(a.updatedAt) || scenarioNumber(b.id) - scenarioNumber(a.id));
}

// ---------------------------------------------------------------------------
// Relecture de l'état enregistré
// ---------------------------------------------------------------------------

/**
 * L'état relu depuis l'instantané. Une fiche illisible est écartée plutôt que
 * de faire tomber le module : le registre d'une station doit toujours s'ouvrir.
 */
export function restoreScenariosState(raw: unknown): ScenariosState {
  const source = (raw ?? {}) as { scenarios?: unknown; seq?: unknown };
  const list = Array.isArray(source.scenarios) ? source.scenarios : [];
  const scenarios: Scenario[] = [];
  for (const item of list) {
    const s = restoreScenario(item);
    if (s) scenarios.push(s);
  }
  const seq = isNum(source.seq) ? Math.max(0, Math.round(source.seq)) : 0;
  return { scenarios, seq: Math.max(seq, ...scenarios.map((s) => scenarioNumber(s.id)), 0) };
}

function restoreScenario(raw: unknown): Scenario | null {
  try {
    const s = (raw ?? {}) as Partial<Scenario> & Record<string, unknown>;
    if (typeof s.id !== "string" || !s.id.startsWith("SIM-")) return null;
    const hazard = pick(s.hazard, SCENARIO_HAZARDS, "Aléa inconnu.");
    const status = pick(s.status, SCENARIO_STATUSES, "État inconnu.");
    const at = typeof s.createdAt === "string" ? s.createdAt : new Date(0).toISOString();
    return {
      id: s.id,
      name: clean(s.name, SCENARIO_LIMITS.nameChars) || s.id,
      hazard,
      place: wholePlace(s.place),
      params: cleanParams(hazard, legacyParams(hazard, (s.params ?? {}) as ScenarioParams)),
      toll: wholeToll(s.toll),
      note: clean(s.note, SCENARIO_LIMITS.noteChars),
      status,
      result: restoreResult(s.result),
      lesson: restoreLesson(s.lesson),
      links: Array.isArray(s.links) ? (s.links as ScenarioLink[]).filter((l) => l && typeof l.id === "string").slice(0, SCENARIO_LIMITS.links) : [],
      ...(typeof s.before === "string" && (SCENARIO_STATUSES as readonly string[]).includes(s.before) ? { before: s.before as ScenarioStatus } : {}),
      createdAt: at,
      createdBy: clean(s.createdBy, 60),
      createdByName: clean(s.createdByName, 80),
      updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : at,
      history: Array.isArray(s.history) ? (s.history as ScenarioEvent[]).filter((e) => e && SCENARIO_EVENT_KINDS.includes(e.kind)).slice(-SCENARIO_LIMITS.history) : [],
      ...(s.seeded === true ? { seeded: true } : {}),
    };
  } catch {
    return null;
  }
}

function restoreResult(raw: unknown): ScenarioResult | null {
  if (!raw || typeof raw !== "object") return null;
  try {
    const r = raw as Partial<ScenarioResult>;
    const model = pick(r.model, SCENARIO_MODELS, "Modèle inconnu.");
    return {
      at: typeof r.at === "string" ? r.at : new Date(0).toISOString(),
      by: clean(r.by, 60),
      byName: clean(r.byName, 80),
      model,
      figures: cleanFigures(r.figures ?? []),
      reached: cleanReached(r.reached ?? []),
      zones: cleanZones(r.zones ?? []),
      exposed: isNum(r.exposed) ? Math.round(r.exposed) : null,
    };
  } catch {
    return null;
  }
}

function restoreLesson(raw: unknown): ScenarioLesson | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Partial<ScenarioLesson>;
  const text = clean(l.text, SCENARIO_LIMITS.lessonChars);
  if (!text) return null;
  return { text, at: typeof l.at === "string" ? l.at : new Date(0).toISOString(), by: clean(l.by, 60), byName: clean(l.byName, 80) };
}
