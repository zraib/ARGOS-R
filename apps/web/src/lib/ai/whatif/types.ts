export type DeltaKind =
  | "aggravationPct"
  | "addUnits"
  | "addHospitalBeds"
  | "windMult"
  | "rainAddMm"
  | "seismicAddMag"
  | "addCasualties"
  | "addAffected";

export interface WhatIfDeltas {
  /** -50..+50 — aggrave (négatif = empiré / positif = amélioration rapide) */
  aggravationPct: number;
  /** 0..10 — unités supplémentaires déployées */
  addUnits: number;
  /** 0..200 — lits d'hôpital supplémentaires */
  addHospitalBeds: number;
  /** 0.5..2.0 — multiplicateur de vent */
  windMult: number;
  /** 0..200 — millimètres de pluie en plus sur 24h */
  rainAddMm: number;
  /** 0..1.0 — magnitude sismique en plus */
  seismicAddMag: number;
  /** 0..200 — victimes supplémentaires (blessés + disparus) */
  addCasualties: number;
  /** 0..1000 — personnes affectées / évacuées en plus */
  addAffected: number;
}

export const DEFAULT_DELTAS: WhatIfDeltas = {
  aggravationPct: 0,
  addUnits: 0,
  addHospitalBeds: 0,
  windMult: 1,
  rainAddMm: 0,
  seismicAddMag: 0,
  addCasualties: 0,
  addAffected: 0,
};

// Le moteur ne rédige rien : il rend des CLÉS et des valeurs (facteur, lecture
// d'une échéance, action recommandée, paramètres modifiés). Les phrases sont
// composées par `texts.ts` à partir du dictionnaire de la langue affichée.

export interface WhatIfSubMetric {
  /** Le facteur mesuré ; son nom se lit dans le dictionnaire (`factor`). */
  key:
    | "severity"
    | "casualties"
    | "deployedCap"
    | "hospitalSat"
    | "weatherImpact"
    | "seismicImpact"
    | "duration";
  value: number; // 0..100
  delta: number; // ± points vs baseline
}

/** Lecture d'une échéance : le risque s'aggrave (Δ > 0), reste un risque résiduel (Δ < 0), ou ne bouge pas. */
export type WhatIfProbabilityKind = "worsening" | "residual" | "future";

export interface WhatIfHorizon {
  score: number; // 0..100 (comme incidentEvolution score risque)
  probability: number; // 0..100 % valeur numérique brute (sigmoïde centrée 45)
  probabilityKind: WhatIfProbabilityKind;
  deltaScore: number; // ± baseline
}

export interface WhatIfRegionImpact {
  /** Nom de la zone fourni par le contexte ; `null` quand il n'y en a pas — le rang nomme alors la couronne. */
  region: string | null;
  /** Rang de la zone, de la plus proche (0) à la plus éloignée (3). */
  rank: number;
  score: number; // 0..100 (métrique risque pour cette région)
  delta: number;
}

/** Actions que le moteur sait recommander ; leur libellé se lit dans le dictionnaire (`action`). */
export type WhatIfActionKey =
  | "deploy_units"
  | "open_beds"
  | "air_assets"
  | "evacuate_basins"
  | "orsec_quake"
  | "road_closures"
  | "health_plan"
  | "safety_perimeter"
  | "landslide_evacuation"
  | "storm_power"
  | "sitrep"
  | "field_awareness"
  | "crisis_cells"
  | "supply_points"
  | "public_guidance";

export interface WhatIfAction {
  key: WhatIfActionKey;
  priority: 1 | 2 | 3;
  /** Estimation d'impact ± points (indicatif) */
  estimatedImpact: number;
}

/** Un levier écarté de sa valeur de base, tel qu'on le cite : « vent ×1,80 », « sévérité atténuée de 20 pts ». */
export type WhatIfMentionKind =
  | "units"
  | "beds"
  | "wind"
  | "rain"
  | "quake"
  | "casualties"
  | "affected"
  | "severityEased"
  | "severityWorsened";

export interface WhatIfMention {
  kind: WhatIfMentionKind;
  /** Valeur du levier (toujours positive pour la sévérité : le sens est dans `kind`). */
  value: number;
}

/** Précision propre au type d'incident ou à l'ampleur d'un levier, ajoutée à la lecture d'ensemble. */
export type WhatIfHintKey = "fire_wind" | "flood_rain" | "quake_magnitude" | "road_weather" | "mass_deployment" | "extended_beds";

/** Ce qui compose la lecture d'ensemble, en plus de la classe d'impact. */
export interface WhatIfInterpretation {
  hint: WhatIfHintKey | null;
  mentions: WhatIfMention[];
}

export interface WhatIfBaseline {
  score: number; // score risque global 0..100
  subMetrics: WhatIfSubMetric[];
  h6: WhatIfHorizon;
  h12: WhatIfHorizon;
  h24: WhatIfHorizon;
  regions: WhatIfRegionImpact[];
}

export interface WhatIfImpact {
  baseline: WhatIfBaseline;
  simulated: {
    score: number;
    subMetrics: WhatIfSubMetric[];
    h6: WhatIfHorizon;
    h12: WhatIfHorizon;
    h24: WhatIfHorizon;
    regions: WhatIfRegionImpact[];
  };
  deltaScore: number; // simulated.score - baseline.score
  /** Classement interprété pour l'UI */
  impactClass: "fort_amelioration" | "amelioration" | "neutre" | "degradation" | "forte_degradation";
  interpret: WhatIfInterpretation;
  topActions: WhatIfAction[];
}

/** Scénarios prédéfinis ; leur nom se lit dans le dictionnaire (`preset`). */
export type WhatIfPresetId =
  | "weather_storm_dbl"
  | "earthquake_plus_flood"
  | "deploy_massive"
  | "hospital_surcharge"
  | "violent_wildfire"
  | "rapid_containment";

export interface WhatIfPreset {
  id: WhatIfPresetId;
  deltas: Partial<WhatIfDeltas>;
}

export interface WhatIfContext {
  incidentType: string;
  region: string;
  /** Severité baseline: high/medium/low */
  severity: "high" | "medium" | "low";
  /** durée depuis déclaration en minutes */
  durationMin: number;
  /** unités déjà déployées baseline */
  deployedUnits: number;
  /** hôpitaux à proximité baseline (nombre) */
  nearbyHospitals: number;
  /** 0..100 — saturation hopitaux baseline */
  hospitalSatPct: number;
  /** victimes baseline (total dead + injured + missing) */
  casualties: number;
  /** personnes affectees baseline */
  affected: number;
  /** météo baseline : vent km/h (moyen) */
  windKmh: number;
  /** météo baseline : pluie 24h mm */
  rain24Mm: number;
  /** séismes proche (0..1 magnitude effective) */
  seismicEffectiveMag: number;
  /** Zones voisines, de la plus proche à la plus éloignée (à défaut : quatre couronnes sans nom) */
  nearbyRegions?: string[];
}
