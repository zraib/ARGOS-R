// ========================================================================
// IRIS — types de la conscience situationnelle (contrat des réponses)
//
// Repris du poste (`lib/ai/situational/types.ts`) : le calcul se fait
// désormais sur le serveur, et le poste lit ces types dans le contrat.
// ========================================================================
export type GlobalAlertLevel =
  | "calme"          // 🟢 situation normale
  | "surveillance"   // 🟡 vigilance standard
  | "vigilance"      // 🟠 vigilance renforcée
  | "alerte_rouge";  // 🔴 alerte maximale

// ---------- textes montrés à l'opérateur ----------
/**
 * Phrases que le moteur de règles sait désigner. Chacune a son gabarit dans
 * les trois dictionnaires (`anticipation.pred.sa`) : le moteur ne rédige rien,
 * l'écran écrit la phrase dans la langue de l'interface.
 */
export const SA_TEXT_KEYS = [
  // synthèse, une phrase par niveau global
  "syn_red",
  "syn_red_no_hospital",
  "syn_red_no_zone",
  "syn_red_bare",
  "syn_vigilance",
  "syn_surveillance",
  "syn_calm",
  // état d'un article en rupture
  "stock_oos",
  "stock_repair",
  // facteurs critiques
  "fac_hospital_load",
  "fac_hospital_load_no_city",
  "fac_hospital_load_high",
  "fac_hospital_tension",
  "fac_critical_many",
  "fac_critical_one",
  "fac_readiness_low",
  "fac_worsening",
  "fac_improving",
  "fac_none",
  // risques imminents
  "risk_hospital_sat",
  "risk_aftershocks",
  "risk_hot_zone",
  "risk_stable",
  // zones sans nom propre
  "zone_hospital_network",
  "zone_epicentre",
  "zone_national",
  "zone_unknown",
] as const;

export type SaTextKey = (typeof SA_TEXT_KEYS)[number];

/**
 * Variables d'une phrase. Un nombre reste un nombre : l'écran le met en forme
 * dans la langue de l'interface. Un nom (établissement, ville, région) est une
 * donnée : il s'écrit tel quel.
 */
export type SaVars = {
  /** Compte principal de la phrase (incidents critiques). */
  n?: number;
  /** Nombre d'incidents actifs. */
  total?: number;
  /** Pourcentage, en points : 93 s'écrit « 93 % ». */
  p?: number;
  nom?: string;
  ville?: string;
  /** Région ou zone. */
  lieu?: string;
};

/** Phrase du dictionnaire, désignée par sa clé, avec ses variables. */
export type SaPhrase = { key: SaTextKey; vars?: SaVars };

/**
 * Texte montré à l'opérateur : une phrase du dictionnaire (moteur de règles)
 * ou un texte libre — rédigé par le modèle, ou repris d'une donnée.
 */
export type SaText = string | SaPhrase;

export type Hotspot = {
  id: string;
  /** Libellé libre du modèle ; le moteur de règles y reporte la région. */
  label: string;
  /** Nom de la région, tel que saisi sur les incidents ; vide quand ils n'en portent pas. */
  region: string;
  typeInc: string;
  sev: "high" | "medium" | "low";
  ll: [number, number];
  poids: number; // 0..1 : part du total national, pondérée par la gravité
  nIncidents: number;
};

export type CriticalFactor = {
  id: string;
  label: SaText;
  type: "capacite" | "saturation" | "blocage" | "evenement" | "materiel";
  impact: "haut" | "moyen" | "faible";
  /** Valeur du facteur. Le moteur de règles rend un nombre, le modèle un nom (lieu, établissement, unité). */
  value?: number | string;
  /**
   * Nature d'une valeur numérique : pourcentage en points (`pct`). Sans elle,
   * un nombre est un compte.
   */
  unit?: "pct";
  linkedIncidentIds?: string[];
  linkedHospitalIds?: string[];
};

export type ResourceCapacity = {
  personnel: number;
  ambulances: number;
  helicos: number;
  vehicules: number;
  litsDispos: number;
  litsOccupesPct: number; // 0..1
  reaDispos: number;
  reaOccupesPct: number; // 0..1
};

export type NextRisk = {
  horizon: "2h" | "6h" | "24h";
  /** Nature du risque : saturation hospitalière, répliques, dégradation d'une zone… */
  type: SaText;
  niveau: "faible" | "modere" | "eleve" | "critique";
  probabilitePct: number; // 0..100
  zone: SaText;
};

// ---------- 6 INDICATEURS PRÉDICTIFS EXCLUSIFS À LA CS (redondance ZÉRO avec KPI dashboard) ----------
export type SituationalForecasts = {
  /** Heure du calcul de ces chiffres : les délais ci-dessous partent de là, même quand la synthèse du modèle est plus ancienne. */
  computedAt: number;
  /** ⏱️ Temps avant saturation globale estimée (minutes). Infini → MAX_SAFE + flag. */
  ttgMinutes: number;
  /** Drapeau si situation stable (temps infini → vrai). */
  ttgStable: boolean;
  /** 🚨 Prochain hôpital le plus proche de la saturation. */
  nextSat?: {
    id?: string;
    nom: string;
    ville?: string;
    occPctNow: number; // 0..1 (actuellement)
    minutesUntilSat: number; // avant 95 % au rythme des admissions attendues ; 0 si déjà saturé, plafonné à 48 h
    alreadySat: boolean;
  };
  /** 🏕️ Besoin HMC prédictif d'ici 6h (nombre + lits). */
  besoinHMC?: {
    nombre: number;
    litsParHMC: number;
    litsTotal: number;
  };
  /** 🔀 Hôpitaux pouvant recevoir des patients sans saturer (<=70% + marge). */
  redirection: {
    nHopitaux: number;
    litsRedirigeables: number;
  };
  /** 📈 Flux patients prédit 6 prochaines heures. */
  flux6h: {
    total: number;
    tendance: "↗ stable" | "↗ en hausse" | "↘ en baisse";
  };
  /** 📦 Stock critique (issues de catalog.equipment : stock<threshold ou cond=oos). */
  stockCritique: {
    niveau: "ok" | "attention" | "alerte";
    /** Articles en rupture : la désignation seule, ou suivie de son état (hors service, en réparation). */
    ruptures: SaText[];
    meta?: {
      nRuptures: number;
      nHorsService: number;
      nSousSeuil: number;
    };
  };
};

export type SituationalAwareness = {
  /** Niveau global de conscience situationnelle. */
  niveauGlobal: GlobalAlertLevel;
  /** Score 0..100 — 0 = calme, 100 = crise majeure. */
  scoreGlobal: number;
  /** Synthèse en une phrase courte : celle du niveau (moteur de règles) ou celle du modèle (≤ 200 caractères, sans chiffre). */
  synthese: SaText;
  /** Nombre RÉEL d'incidents actifs (toutes régions, sans le tronquage des cinq points chauds). */
  totalIncidents: number;
  /** 3-5 points chauds géographiques les plus critiques. */
  pointsChauds: Hotspot[];
  /** 4-6 facteurs critiques (impact haut / moyen / faible). */
  facteursCritiques: CriticalFactor[];
  /** 🧠 INDICATEURS PRÉDICTIFS EXCLUSIFS (PAS redondance KPI dashboard). */
  predictions: SituationalForecasts;
  /** 3 risques imminents (horizon 2h / 6h / 24h). */
  risquesProchaines: NextRisk[];
  /** Modèle LLM ayant généré la conscience. */
  modelName?: string;
  /** Généré à. */
  generatedAt: number;
  /** true = IA inférée LLM, false = fallback déterministe. */
  fromAI: boolean;
  /** Meta pour affichage marge réseau (chip TTG « Réseau stable »). */
  _debugLitsTot?: number;
  _debugLitsOcc?: number;
};
