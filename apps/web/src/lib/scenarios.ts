// ============================================================================
// IRIS — registre des scénarios : types du contrat et lectures pures de l'écran
//
// Les scénarios viennent de `/scenarios` (ADR 0100) ; ce fichier ne fait que
// les compter, les classer et dire quels gestes une fiche permet, sans état.
// Les règles qui comptent sont celles du serveur : l'écran ne propose que ce
// que le serveur acceptera.
// ============================================================================

import type { ScenarioContentBody } from "@/lib/api-client";
import type { components } from "@/lib/api-client/openapi";
import { ACT_LEVEL, regionLevel, type HazardKind, type Level, type RegionWatch } from "@/lib/anticipation/vigilance";
import { TYPE_ICONS, UI_ICONS } from "@/lib/icons";

type Schemas = components["schemas"];
/** Le registre tel que `/scenarios` le sert. */
export type ScenariosRegisterView = Schemas["ScenariosRegisterView"];
export type Scenario = Schemas["ScenarioView"];
export type ScenarioHazard = Scenario["hazard"];
export type ScenarioStatus = Scenario["status"];
export type ScenarioEvent = Scenario["history"][number];
export type ScenarioToll = Scenario["toll"];
export type ScenarioParams = Scenario["params"];
export type ScenarioResult = NonNullable<Scenario["result"]>;
export type ScenarioReach = ScenarioResult["reached"][number];
export type ScenarioZone = ScenarioResult["zones"][number];
export type ScenarioFigure = ScenarioResult["figures"][number];
export type ScenarioModel = ScenarioResult["model"];
export type ScenarioLink = Scenario["links"][number];
export type Trial = Scenario["trial"];
export type TrialLine = Trial["lines"][number];
export type TrialNeedKey = TrialLine["key"];
/** Le lieu tel que la fenêtre le tient : le point peut manquer tant qu'il n'est pas posé. */
export interface ScenarioPlaceDraft {
  label?: string;
  province?: string;
  region?: string;
  /** `null` tant qu'aucun point n'est posé sur la carte. */
  ll: [number, number] | null;
}

/** Le contenu d'un scénario tel que la fenêtre le tient, avant de partir au serveur. */
export interface ScenarioDraft {
  name: string;
  hazard: ScenarioHazard;
  place: ScenarioPlaceDraft;
  params: ScenarioParams;
  toll: ScenarioToll;
  note?: string;
}

/** Le centre du pays : la carte de la fenêtre s'y ouvre tant qu'aucun point n'est posé. */
export const COUNTRY_CENTRE: [number, number] = [-7.09, 31.79];

/** Les cinq aléas, dans l'ordre de l'écran. */
export const SCENARIO_HAZARDS: readonly ScenarioHazard[] = ["quake", "tsunami", "plume", "fire", "flood"];

/** L'ordre dans lequel l'écran présente les états (filtre, compteurs, registre). */
export const STATUS_ORDER: readonly ScenarioStatus[] = ["computed", "draft", "used", "archived"];

/** Les besoins de l'épreuve, dans l'ordre où on les lit. */
export const TRIAL_NEEDS: readonly TrialNeedKey[] = ["beds", "intensive", "morgue", "shelter", "units"];

/** Bornes du serveur (`SCENARIO_LIMITS`). */
export const SCENARIO_LIMITS = { name: 80, place: 80, note: 600, lesson: 1200, toll: 200_000, units: 500, horizonH: 48 } as const;

/** L'icône d'un aléa : la même que celle de l'opération de cette nature. */
export const HAZARD_ICON: Readonly<Record<ScenarioHazard, string>> = {
  quake: TYPE_ICONS.earthquake,
  plume: UI_ICONS.nrbc,
  fire: TYPE_ICONS.wildfire,
  flood: TYPE_ICONS.flood,
  tsunami: TYPE_ICONS.tsunami,
};

/** L'aléa de la vigilance qui correspond ; `null` pour le panache et le tsunami, que la veille ne mesure pas. */
export const WATCHED_AS: Readonly<Record<ScenarioHazard, HazardKind | null>> = {
  quake: "quake",
  plume: null,
  fire: "fire",
  flood: "flood",
  tsunami: null,
};

/** Le modèle qu'un aléa emploie ; le premier est celui par défaut. */
export const MODELS_OF: Readonly<Record<ScenarioHazard, readonly ScenarioModel[]>> = {
  quake: ["allen-2012", "bakun-wentworth"],
  plume: ["atp45", "erg"],
  fire: ["rothermel", "front"],
  flood: ["inertial", "runoff"],
  tsunami: ["okada-swe"],
};

/**
 * Les modèles qu'un aléa emploie aujourd'hui : le premier de sa liste, les
 * suivants ne servant qu'à lire les fiches qu'ils ont calculées. Le panache
 * fait exception : ses deux référentiels se tracent ensemble, et la fiche
 * enregistre celui qu'on retient (ADR 0105).
 */
export const currentModels = (hazard: ScenarioHazard): readonly ScenarioModel[] => (hazard === "plume" ? MODELS_OF.plume : MODELS_OF[hazard].slice(0, 1));

/** Un paramètre du modèle tel que la fenêtre le demande : sa clé, son unité, ses bornes, son pas. */
export interface ParamField {
  key: keyof ScenarioParams;
  unit: "" | "km" | "kmh" | "deg" | "kg" | "c" | "pct" | "h" | "m3s" | "hm3" | "m";
  min: number;
  max: number;
  step: number;
  /** Valeur proposée à l'ouverture. */
  preset: number;
}

/** Ce que chaque aléa demande, dans l'ordre du geste. Mêmes bornes que le serveur. */
export const PARAMS_OF: Readonly<Record<ScenarioHazard, readonly ParamField[]>> = {
  quake: [
    // Le domaine sur lequel l'équation d'intensité a été ajustée (ADR 0104).
    { key: "magnitude", unit: "", min: 5, max: 7.9, step: 0.1, preset: 6.5 },
    { key: "depthKm", unit: "km", min: 5, max: 200, step: 1, preset: 15 },
  ],
  // Ce que les gabarits lisent (ADR 0105) : le vent. L'ampleur et la substance sont des choix.
  plume: [
    { key: "windKmh", unit: "kmh", min: 0, max: 200, step: 1, preset: 15 },
    { key: "windFromDeg", unit: "deg", min: 0, max: 359, step: 5, preset: 0 },
  ],
  fire: [
    { key: "windKmh", unit: "kmh", min: 0, max: 200, step: 1, preset: 25 },
    { key: "windFromDeg", unit: "deg", min: 0, max: 359, step: 5, preset: 0 },
    { key: "tempC", unit: "c", min: -20, max: 55, step: 1, preset: 32 },
    { key: "humidityPct", unit: "pct", min: 0, max: 100, step: 1, preset: 25 },
    { key: "livePct", unit: "pct", min: 30, max: 300, step: 5, preset: 80 },
    // Au-delà d'une journée, un feu libre sur un combustible uniforme ne dit plus rien.
    { key: "horizonH", unit: "h", min: 1, max: 24, step: 1, preset: 6 },
  ],
  // Ce que toute crue demande ; ce qui décrit son eau dépend de sa source (`FLOOD_FIELDS`).
  flood: [{ key: "horizonH", unit: "h", min: 1, max: SCENARIO_LIMITS.horizonH, step: 1, preset: 12 }],
  // Un tsunami se joue sur quelques heures : au-delà, l'onde a quitté la grille.
  tsunami: [{ key: "horizonH", unit: "h", min: 1, max: 8, step: 1, preset: 4 }],
};

/**
 * Ce qui décrit un séisme libre, quand le tsunami ne part pas d'une faille
 * connue. L'épicentre proposé est dans le golfe de Cadix, au large du cap
 * Saint-Vincent : là où les failles candidates de 1755 se trouvent.
 */
export const FREE_QUAKE_FIELDS: readonly ParamField[] = [
  { key: "magnitude", unit: "", min: 6, max: 9, step: 0.1, preset: 7.5 },
  { key: "strikeDeg", unit: "deg", min: 0, max: 359, step: 1, preset: 60 },
  { key: "dipDeg", unit: "deg", min: 5, max: 90, step: 1, preset: 35 },
  { key: "topKm", unit: "km", min: 0, max: 50, step: 0.5, preset: 5 },
  { key: "srcLat", unit: "deg", min: -90, max: 90, step: 0.01, preset: 35.8 },
  { key: "srcLng", unit: "deg", min: -180, max: 180, step: 0.01, preset: -9.9 },
];

export const FLOOD_SOURCES = ["river", "lake", "dam"] as const;
export type FloodSource = (typeof FLOOD_SOURCES)[number];

const FLOOD_FLOW: ParamField = { key: "flow", unit: "m3s", min: 1, max: 20_000, step: 10, preset: 1_500 };
const FLOOD_DURATION: ParamField = { key: "durationH", unit: "h", min: 1, max: 72, step: 1, preset: 6 };
const FLOOD_VOLUME: ParamField = { key: "volumeHm3", unit: "hm3", min: 0.1, max: 5_000, step: 0.1, preset: 50 };
const FLOOD_HEIGHT: ParamField = { key: "damHeightM", unit: "m", min: 5, max: 250, step: 1, preset: 40 };

/**
 * Ce qui décrit l'eau d'une crue, selon sa source (mêmes règles que le
 * serveur). Une crue de rivière : sa pointe et sa durée. Un déversement (lac,
 * évacuateur, lâcher) : un volume et le temps qu'il met à partir. Une rupture
 * de barrage : le volume retenu et la hauteur d'eau, dont la brèche tire son
 * débit.
 */
export const FLOOD_FIELDS: Readonly<Record<FloodSource, readonly ParamField[]>> = {
  river: [FLOOD_FLOW, FLOOD_DURATION],
  lake: [FLOOD_VOLUME, FLOOD_DURATION],
  dam: [FLOOD_VOLUME, FLOOD_HEIGHT],
};

/** La source d'une crue telle que la fiche la dit ; une rivière à défaut. */
export function floodSourceOf(params: ScenarioParams): FloodSource {
  return (FLOOD_SOURCES as readonly string[]).includes(String(params.source)) ? (params.source as FloodSource) : "river";
}

/** Les nombres que la fenêtre demande pour ce scénario : ceux de l'aléa, ceux d'un séisme libre quand c'en est un, ceux de la source d'une crue. */
export function fieldsOf(hazard: ScenarioHazard, params: ScenarioParams): readonly ParamField[] {
  if (hazard === "tsunami" && params.fault === "custom") return [...FREE_QUAKE_FIELDS, ...PARAMS_OF.tsunami];
  if (hazard === "flood") return [...FLOOD_FIELDS[floodSourceOf(params)], ...PARAMS_OF.flood];
  return PARAMS_OF[hazard];
}

/** Tous les champs qu'une fiche peut porter, tous aléas confondus : pour écrire un nombre avec son unité. */
export const ALL_FIELDS: readonly ParamField[] = [...Object.values(PARAMS_OF).flat(), ...FREE_QUAKE_FIELDS, FLOOD_FLOW, FLOOD_DURATION, FLOOD_VOLUME, FLOOD_HEIGHT];

/**
 * L'hypothèse d'une crue pour cette source : ce que la source demande, repris
 * de `params` quand il le porte, posé à la valeur conseillée sinon ; ce qui ne
 * va pas avec elle est écarté. Sert à changer de source dans la fenêtre.
 */
export function floodParamsFor(source: FloodSource, params: ScenarioParams): ScenarioParams {
  const out: Record<string, unknown> = { source };
  for (const f of [...FLOOD_FIELDS[source], ...PARAMS_OF.flood]) {
    const v = (params as Record<string, unknown>)[f.key];
    out[f.key] = typeof v === "number" && Number.isFinite(v) ? v : f.preset;
  }
  return out as ScenarioParams;
}


/** Les choix (et non les nombres) que chaque aléa demande. */
export const CHOICES_OF: Readonly<Record<ScenarioHazard, readonly ("spill" | "source" | "fuel" | "night" | "fault")[]>> = {
  quake: ["night"],
  plume: ["spill", "night"],
  fire: ["fuel"],
  flood: ["source"],
  tsunami: ["fault"],
};

/** L'ampleur d'un déversement, au sens de l'ERG : c'est elle que sa table des distances demande. */
export const SPILL_KINDS = ["small", "large"] as const;
/** Les failles d'un tsunami, dans l'ordre de l'écran ; `custom` : un séisme libre (`lib/tsunami/source.ts`). */
export const TSUNAMI_FAULTS = ["hsf", "mpf", "gbf", "pbf", "cwf", "custom"] as const;
export type TsunamiFault = (typeof TSUNAMI_FAULTS)[number];
export const FAULT_MECHANISMS = ["reverse", "normal", "strike"] as const;
/** Les combustibles d'un feu : les dix lits normalisés du simulateur (`lib/fire/fuels.ts`), les mêmes clés que le serveur. */
export { FUEL_KINDS } from "@/lib/fire/fuels";

/** Un scénario qui a tout ce qu'il faut pour être calculé. */
export function computable(s: Scenario): boolean {
  return s.status !== "archived";
}

/** Ce qui manque à ce scénario dans sa région : les lignes de l'épreuve qui ne sont pas couvertes. */
export function gapsOf(s: Scenario): TrialLine[] {
  return s.trial.lines.filter((l) => l.need > 0 && l.gapRegion > 0);
}

/** Ce qui manque dans tout le pays : le scénario ne tient pas, même en faisant venir de loin. */
export function countryGaps(s: Scenario): TrialLine[] {
  return s.trial.lines.filter((l) => l.need > 0 && l.gapCountry > 0);
}

/** Le scénario a-t-il un bilan posé ? Sans bilan, l'épreuve ne dit rien. */
export function hasToll(toll: ScenarioToll): boolean {
  return toll.injured > 0 || toll.dead > 0 || toll.sheltered > 0 || toll.units > 0;
}

/** Ce que la station a joué : une fiche calculée, hors archive, fait foi. */
export function played(s: Scenario): boolean {
  return s.status !== "archived" && s.result !== null;
}

// ---------------------------------------------------------------------------
// Le registre : compter, chercher, filtrer
// ---------------------------------------------------------------------------

/** Texte sans accents ni casse, pour la recherche. */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Ce que le registre montre : un état, un aléa, une région, un texte. */
export interface ScenariosFilter {
  status: "all" | ScenarioStatus;
  hazard: ScenarioHazard | null;
  region: string | null;
  query: string;
}
export const NO_FILTER: ScenariosFilter = { status: "all", hazard: null, region: null, query: "" };

export function filterScenarios(list: readonly Scenario[], f: ScenariosFilter): Scenario[] {
  const q = plain(f.query.trim());
  return list.filter(
    (s) =>
      (f.status === "all" || s.status === f.status) &&
      (f.hazard === null || s.hazard === f.hazard) &&
      (f.region === null || s.place.region === f.region) &&
      (!q || plain([s.id, s.name, s.place.label, s.place.province, s.place.region, s.note, s.lesson?.text ?? ""].join(" ")).includes(q)),
  );
}

/** Combien de scénarios à chaque état. */
export type ScenariosSummary = Record<ScenarioStatus | "total", number>;

export function summarise(list: readonly Scenario[]): ScenariosSummary {
  const n = (st: ScenarioStatus) => list.filter((s) => s.status === st).length;
  return { total: list.length, draft: n("draft"), computed: n("computed"), used: n("used"), archived: n("archived") };
}

// ---------------------------------------------------------------------------
// La matrice de l'accueil : ce qui a été joué, face à ce qui s'annonce
// ---------------------------------------------------------------------------

/** L'état d'une case : jouée et exploitée, jouée, au brouillon, jamais jouée — et le manque quand la vigilance monte. */
export type CoverState = "used" | "played" | "draft" | "missing" | "none";

export interface CoverCell {
  region: string;
  hazard: ScenarioHazard;
  /** Les scénarios de cette case, hors archive. */
  scenarios: Scenario[];
  /** Le niveau de vigilance de la région pour cet aléa, quand la veille le mesure. */
  level: Level | null;
  state: CoverState;
}

/**
 * Ce que la station a joué, région par région et aléa par aléa. Une case est
 * « manquante » quand la vigilance y est haute et qu'aucun scénario n'a été
 * calculé : c'est là qu'il faut jouer d'abord.
 */
export function coverOf(scenarios: readonly Scenario[], regions: readonly string[], watch: readonly RegionWatch[]): CoverCell[][] {
  return regions.map((region) => {
    const seen = watch.find((r) => r.region === region);
    return SCENARIO_HAZARDS.map((hazard): CoverCell => {
      const here = scenarios.filter((s) => s.hazard === hazard && s.place.region === region && s.status !== "archived");
      const watched = WATCHED_AS[hazard];
      const level = seen && watched ? regionLevel(seen, watched, null) : null;
      const state: CoverState = here.some((s) => s.status === "used")
        ? "used"
        : here.some(played)
          ? "played"
          : here.length > 0
            ? "draft"
            : (level ?? 0) >= ACT_LEVEL
              ? "missing"
              : "none";
      return { region, hazard, scenarios: here, level, state };
    });
  });
}

/** Les leçons écrites qui n'ont encore rien fait écrire : le travail qui reste. */
export function openLessons(scenarios: readonly Scenario[]): Scenario[] {
  return scenarios.filter((s) => s.status === "used" && s.lesson !== null && s.links.length === 0);
}

/** Les scénarios calculés qu'on n'a pas encore conclus. */
export function toConclude(scenarios: readonly Scenario[]): Scenario[] {
  return scenarios.filter((s) => s.status === "computed");
}

/** Les scénarios à calculer : l'hypothèse est posée, le modèle n'a pas tourné. */
export function toCompute(scenarios: readonly Scenario[]): Scenario[] {
  return scenarios.filter((s) => s.status === "draft");
}

/** Le dernier geste d'une fiche : ce qu'il s'est passé, et quand. */
export function lastEvent(s: Scenario): ScenarioEvent | null {
  return s.history.length > 0 ? s.history[s.history.length - 1] : null;
}

/** Ce que la fenêtre d'ajout pose au départ, pour un aléa : les valeurs conseillées du modèle, et aucun point. */
export function draftFor(hazard: ScenarioHazard): ScenarioDraft {
  const params: ScenarioParams = {};
  for (const f of PARAMS_OF[hazard]) (params as Record<string, number>)[f.key] = f.preset;
  // Le grand déversement : l'hypothèse prudente, celle que le serveur retient quand rien n'est dit.
  if (hazard === "plume") params.spill = "large";
  if (hazard === "flood") Object.assign(params, floodParamsFor("river", params));
  if (hazard === "fire") params.fuel = "matorral";
  if (hazard === "tsunami") params.fault = "hsf";
  return {
    name: "",
    hazard,
    place: { ll: null },
    params,
    toll: { injured: 0, urgent: 0, dead: 0, sheltered: 0, units: 0 },
  };
}

/** Le contenu d'une fiche, tel que la fenêtre de modification le reprend. */
export function contentOf(s: Scenario): ScenarioDraft {
  return {
    name: s.name,
    hazard: s.hazard,
    place: {
      ...(s.place.label ? { label: s.place.label } : {}),
      ...(s.place.province ? { province: s.place.province } : {}),
      ...(s.place.region ? { region: s.place.region } : {}),
      ll: [s.place.ll[0], s.place.ll[1]],
    },
    params: s.params,
    toll: s.toll,
    ...(s.note ? { note: s.note } : {}),
  };
}

/** Le contenu tel qu'on l'envoie au serveur. Le point est posé : `draftChecks` l'exige avant. */
export function bodyOf(d: ScenarioDraft): ScenarioContentBody {
  return {
    name: d.name.trim(),
    hazard: d.hazard,
    place: {
      ...(d.place.label?.trim() ? { label: d.place.label.trim() } : {}),
      ...(d.place.province ? { province: d.place.province } : {}),
      ...(d.place.region ? { region: d.place.region } : {}),
      ll: d.place.ll ?? COUNTRY_CENTRE,
    },
    params: d.params,
    toll: d.toll,
    ...(d.note?.trim() ? { note: d.note.trim() } : {}),
  };
}
