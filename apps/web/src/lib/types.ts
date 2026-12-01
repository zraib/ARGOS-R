import type { components } from "@/lib/api-client/openapi";
// ============================================================================
// ARGOS — types du domaine
// Partagés par la couche de données, le store et l'UI.
//
// Les objets que le serveur renvoie (incidents, unités, hôpitaux…) ne sont
// PLUS écrits à la main ici : ils viennent du contrat OpenAPI généré depuis
// les types de l'API (`apps/api/src/contracts`). Si le serveur change la forme
// d'un objet, `npm run contract:sync` met ces types à jour et le compilateur
// signale chaque écran à adapter. Les autres types restent locaux tant que
// leur route n'est pas décrite dans le contrat.
// ============================================================================

type Schemas = components["schemas"];

/** Incident tel que le serveur le renvoie (contrat OpenAPI). */
export type Incident = Schemas["Incident"];
/** Sous-incident (effet domino) rattaché à un incident parent. */
export type SubIncident = Schemas["SubIncident"];
/** Volet NRBC d'un incident : famille, substance du catalogue, ampleur, rejet. */
export type NrbcDetails = Schemas["NrbcDetails"];
/** Unité d'intervention (contrat OpenAPI). */
export type Unit = Schemas["Unit"];
/** Hôpital du réseau (contrat OpenAPI). */
export type Hospital = Schemas["Hospital"];
/** Hôpital de campagne (contrat OpenAPI). */
export type FieldHospital = Schemas["FieldHospital"];
/** Site funéraire / morgue (contrat OpenAPI). */
export type MorgueSite = Schemas["MorgueSite"];
export type MorgueStatus = Schemas["MorgueStatus"];
/** Élément du fil d'événements (contrat OpenAPI). */
export type FeedItem = Schemas["FeedItem"];
/** Poste de commandement rattaché à un incident (contrat OpenAPI). */
export type IncidentPost = Schemas["IncidentPost"];
/** Type d'incident du catalogue paramétrable (libellés trilingues + icône). */
export type IncidentTypeDef = Schemas["IncidentTypeDef"];
export type SubIncidentTypeDef = Schemas["SubIncidentTypeDef"];
/** Catalogue des sous-types + mapping par type d'incident principal. */
export type SubIncidentCatalog = Schemas["SubIncidentCatalog"];
/** Province du référentiel, avec sa position sur la silhouette du tableau de bord. */
export type Province = Schemas["Province"];
/** Ville / commune du référentiel de localisation fine. */
export type City = Schemas["CityDef"];
/** Itinéraire animé sur la carte (convoi, rotation d'hélicoptère). */
export type VehRoute = Schemas["VehRoute"];
/** Statistiques de commandement (`/dashboard/stats`). */
export type DashStats = Schemas["DashStats"];
export type Channel = Schemas["Channel"];
export type ChannelKind = Channel["kind"];
export type CommCategory = Schemas["CommCategory"];
/** Pièce jointe d'un message — le contenu vit côté serveur. */
export type CommAttachment = Schemas["CommAttachment"];
/**
 * Message du centre de communication. `mine` n'est jamais servi : le même
 * message part vers tous les postes, il se décide ici (`marquerMiens`).
 */
export type CommMessage = Schemas["CommMessage"] & { mine?: boolean };
/** Qui tient quoi : titulaire d'une entité affectée ou d'un poste déployé. */
export type Responsible = Schemas["Responsible"];
export type IncidentNotice = Schemas["IncidentNotice"];
export type PasswordResetNotice = Schemas["PasswordResetNotice"];
/** Alerte adressée au compte (incident déclaré dans sa région…). */
export type Notice = Schemas["Notice"];
/** Feature flags par module (`/flags`). */
export type FeatureFlags = Schemas["FeatureFlags"];
/** Entrée du journal d'audit, chaînée par hash (`/audit`). */
export type AuditEntry = Schemas["AuditEntry"];
/** Vérification de la chaîne d'audit (`/audit/verify`). */
export type AuditVerification = Schemas["AuditVerification"];

export type Lang = "fr" | "ar" | "en";

/**
 * Type d'incident : identifiant du catalogue PARAMÉTRABLE servi par l'API
 * (/incident-types). Chaîne libre — la plateforme peut enregistrer de nouveaux
 * types sans modifier le code.
 */
export type IncidentType = string;

export type Severity = "high" | "medium" | "low";
export type IncidentStatus = "open" | "prog" | "closed";


// --- Missions : la boucle fermée (ADR 0007, docs/08-workflow-operationnel.md) ---

/** Nature de la boucle. Le cycle de vie est le même pour les trois. */
export type MissionKind = "order" | "resource_request" | "transfer";
/** États de la boucle. */
export type MissionState = "issued" | "accepted" | "declined" | "in_progress" | "completed" | "cancelled";
/** Jalons d'exécution. */
export type MissionMilestoneKey = "en_route" | "on_site" | "handover";

/** Partie prenante (émetteur ou destinataire). */
export interface MissionParty {
  role: string;
  userId?: string;
  entity?: string;
}

/** Mission telle que servie par l'API. */
export interface Mission {
  id: string;
  kind: MissionKind;
  incidentId: string;
  label: string;
  from: MissionParty;
  to: MissionParty;
  state: MissionState;
  milestones: { key: MissionMilestoneKey; at: string; by: string }[];
  /** Motif — présent au refus et à l'annulation. */
  reason?: string;
  payload: Record<string, unknown> & { kind: MissionKind };
  issuedAt: string;
  updatedAt: string;
}

/** Familles de menace NRBC (volet déclaratif d'un incident de type nrbc). */
export type NrbcFamily = "N" | "R" | "B" | "C";

/** Substance chimique du catalogue API (table 1 de l'ERG 2024). */
export interface NrbcSubstance {
  id: string;
  un: string;
  ergGuide: string;
  labels: { fr: string; ar: string; en: string };
  state: "gas" | "liquid";
  small: { isolationM: number; protectDayKm: number; protectNightKm: number };
  large: { isolationM: number; protectDayKm: number; protectNightKm: number };
  /** false = distances à confirmer sur l'ERG 2024 — l'UI l'affiche. */
  ergVerified: boolean;
}

/** Zone du panache : propriétés portées par chaque Feature GeoJSON de l'API. */
export interface NrbcPlumeZoneProps {
  model: "atp45" | "erg";
  level: "danger" | "protection" | "vigilance";
  kind: "circle" | "wedge" | "square";
  /**
   * Nappe d'AXE émise sous le seuil de vent ATP-45 (lot N-4e) : elle dit la
   * direction la plus probable, elle n'est pas un périmètre à poser. Le cercle
   * de vigilance qui l'accompagne reste la zone doctrinale.
   */
  lowWind?: boolean;
  radiusKm: number | null;
  reachKm: number | null;
}

/** Panache estimé d'un incident NRBC (réponse /nrbc/plume/:id). */
export interface NrbcPlume {
  incidentId: string;
  substance: Pick<NrbcSubstance, "id" | "un" | "ergGuide" | "labels" | "ergVerified"> | null;
  spill: "small" | "large";
  hour: number;
  /** Vent du pas de prévision retenu — null si la prévision est indisponible. */
  wind: { speedKmh: number; fromDeg: number; time: string; isDay: boolean } | null;
  models: ("atp45" | "erg")[];
  generatedAt: string;
  fc: {
    type: "FeatureCollection";
    features: {
      type: "Feature";
      properties: NrbcPlumeZoneProps;
      geometry: { type: "Polygon"; coordinates: [number, number][][] };
    }[];
  };
}

export type UnitReadiness = "ready" | "deployed" | "standby";

/**
 * Réseau et échelon d'un établissement de santé — pilote le symbole
 * cartographique et les filtres Hospinet (voir lib/hospitals.ts) :
 * militaire, campagne militaire, civil (CHP/local/psy), régional civil (CHR),
 * universitaire civil (CHU), campagne civil.
 */
export type HospitalKind = "mil" | "mil_field" | "civ" | "civ_reg" | "civ_univ" | "civ_field";

export type HospitalServiceKey = "rea" | "chirurgie" | "medecine" | "urgences" | "pediatrie" | string;

export interface HospitalStoredService {
  key: HospitalServiceKey;
  name: string;
  total: number;
  occ: number;
}

export type WardStatus = "open" | "saturated" | "closed";

export interface HospitalWard {
  id: string;
  key: HospitalServiceKey;
  name: string;
  lits: number;
  occ: number;
  statut: WardStatus;
  chef?: string | null;
}

/**
 * Référentiel ARGOS des types de services hospitaliers (~20 familles).
 * L'opérateur choisit depuis ce dropdown ; le type peut aussi être libre.
 */
export const ARGOS_WARD_REFERENCE: { key: HospitalServiceKey; label: string; default?: boolean }[] = [
  { key: "rea",           label: "Réanimation / USIC", default: true },
  { key: "chirurgie",     label: "Chirurgie générale", default: true },
  { key: "chir_digest",   label: "Chirurgie digestive" },
  { key: "orthopedie",    label: "Orthopédie - Traumatologie" },
  { key: "cardio",        label: "Cardiologie" },
  { key: "pneumo",        label: "Pneumologie" },
  { key: "medecine",      label: "Médecine interne", default: true },
  { key: "urgences",      label: "Urgences", default: true },
  { key: "pediatrie",     label: "Pédiatrie", default: true },
  { key: "maternite",     label: "Maternité / Obstétrique" },
  { key: "geriatrie",     label: "Gériatrie / SSR" },
  { key: "neuro",         label: "Neurologie" },
  { key: "hepato",        label: "Hépato-gastro-entérologie" },
  { key: "nephro",        label: "Néphrologie / Dialyse" },
  { key: "rhumato",       label: "Rhumatologie" },
  { key: "orl",           label: "ORL" },
  { key: "ophtalmo",      label: "Ophtalmologie" },
  { key: "oncologie",     label: "Oncologie / Hémato" },
  { key: "psychiatrie",   label: "Psychiatrie" },
  { key: "reeducation",   label: "Rééducation / MPR" },
];

export type FieldHospStatus = "op" | "partial";

// --- Communications ------------------------------------------------------

/** Compte joignable, tel que l'annuaire du centre de communication le rend. */
export interface DirectoryEntry {
  matricule: string;
  nom: string;
  grade?: string;
  roles: string[];
}

/** Natures de poste posables sur la carte d'une opération (miroir de l'API). */
export type PostKind = "opcom" | "tacom" | "bluecell" | "greencell" | "orangecell" | "shelter" | "equipment";

/** Un poste occupé sur une opération (contrat OpenAPI, `/incidents/{id}/deployments`). */
export type DeployedPost = Schemas["DeployedPost"];
/** Un compte déployable (PC, cellule) et l'opération qu'il sert déjà (contrat OpenAPI, `/deployable-posts`). */
export type DeployableAccount = Schemas["DeployablePost"];

/** Un compte réellement connecté, tel que le flux temps réel le rapporte. */
export interface PresenceUser {
  matricule: string;
  role: string;
  /** Nombre de flux ouverts : deux onglets font UN présent, pas deux. */
  sessions: number;
  since: string;
}

/** Interlocuteur du centre de communication (contrat OpenAPI). */
export type Member = Schemas["Member"];

// --- Flux externes : sismologie (EMSC) & météo (Open-Meteo) --------------
// Contrats stables servis par l'API (proxy souverain, voir docs/adr/0002).

/** Séisme normalisé depuis le CSEM/EMSC (API /seismic/events). */
export interface SeismicEvent {
  id: string;
  /** ISO 8601 UTC */
  time: string;
  mag: number;
  magType: string;
  depth: number;
  region: string;
  lat: number;
  lon: number;
  /** [lng, lat] pour la carte */
  ll: [number, number];
  /** Type d'événement (earthquake, quarry blast…). */
  evtype: string;
  /** Agence / réseau d'origine. */
  agency: string;
  /** Dernière mise à jour de la solution (ISO 8601). */
  lastUpdate: string;
  /** Identifiant source EMSC. */
  sourceId: string;
}

/** Ville sélectionnable pour la météo (API /weather/cities). */
export interface WeatherCity {
  id: string;
  nom: string;
  lat: number;
  lon: number;
}

/** Conditions actuelles (API /weather/forecast). */
export interface WeatherNow {
  temp: number;
  feels: number;
  humidity: number;
  wind: number;
  gust: number;
  windDir: number;
  precip: number;
  pressure: number;
  cloud: number;
  code: number;
}

/** Prévision journalière (API /weather/forecast). */
export interface WeatherDay {
  date: string;
  code: number;
  tmax: number;
  tmin: number;
  precip: number;
  precipProb: number;
  feelMax: number;
  feelMin: number;
  windMax: number;
  gustMax: number;
  uvMax: number;
  sunrise: string;
  sunset: string;
}

/** Prévisions météo pour un point (API /weather/forecast). */
export interface WeatherForecast {
  lat: number;
  lon: number;
  current: WeatherNow;
  daily: WeatherDay[];
}

/** Série horaire d'un point de la grille météo (API /weather/grid). */
export interface WeatherGridPoint {
  lat: number;
  lon: number;
  temp: number[];
  wind: number[];
  /** Direction d'où vient le vent (degrés), par heure. */
  windDir: number[];
  /** Probabilité de précipitations (%), par heure. */
  precipProb: number[];
}

/** Grille météo animée : heures de prévision partagées + points (row-major). */
export interface WeatherGridSeries {
  times: string[];
  points: WeatherGridPoint[];
}

// --- Alertes sismiques (configuration serveur) ---------------------------

/** Autorité notifiée (SMS + e-mail) lors d'un séisme national ≥ seuil. */
export interface AuthorityContact {
  name: string;
  phone: string;
  email: string;
}

/** Configuration des alertes sismiques (GET/PATCH /seismic/alert-config). */
export interface SeismicAlertConfig {
  /** Seuil national : SMS + e-mail aux autorités + alerte rouge dans l'app. */
  maMinMag: number;
  /** Seuil mondial : simple notification dans l'app. */
  globalMinMag: number;
  contacts: AuthorityContact[];
}

/** Trace d'un envoi SMS/e-mail aux autorités (historique serveur). */
export interface SeismicNotification {
  id: string;
  quakeId: string;
  mag: number;
  region: string;
  quakeTime: string;
  sentAt: string;
  contacts: number;
  channels: ("sms" | "email")[];
}

// --- Sélection sur la carte opérationnelle -------------------------------

export type MarkerKind = "unit" | "hosp" | "inc" | "veh" | "field" | "acft" | "post" | "morgue";

// --- suivi aérien (feux de forêt) ---
// Miroir des types du module `aviation` de l'API. Le poste de commandement ne
// suit que les aéronefs qu'un opérateur a explicitement inscrits.

export type AircraftRole = "waterbomber" | "helicopter" | "observation" | "transport" | "medevac";
export type AircraftCodeKind = "icao24" | "registration" | "callsign" | "squawk";
export type TrackingStatus = "airborne" | "ground" | "no_signal";

export interface TrackedAircraft {
  id: string;
  code: string;
  codeKind: AircraftCodeKind;
  icao24?: string;
  label: string;
  role: AircraftRole;
  incidentId?: string;
  archived: boolean;
  addedAt: string;
  addedBy: string;
}

export interface AircraftPosition {
  icao24: string;
  callsign: string | null;
  lat: number;
  lon: number;
  ll: [number, number];
  /** Altitude en mètres. */
  altitude: number | null;
  /** Cap vrai en degrés (0 = nord). */
  heading: number | null;
  /** Vitesse sol en m/s. */
  velocity: number | null;
  verticalRate: number | null;
  onGround: boolean;
  squawk: string | null;
  lastContact: string;
  originCountry: string | null;
}

export interface TrackedAircraftState {
  aircraft: TrackedAircraft;
  position: AircraftPosition | null;
  status: TrackingStatus;
}

export interface MapSelection {
  kind: MarkerKind;
  id: string;
}

// --- crues : Google Flood Hub, servi par l'API (ADR 0010) --------------------
// Miroir du contrat du courtier `flood.service.ts`. Le navigateur ne voit
// jamais Google : jauges, statuts, prévisions et polygones viennent de l'API.

export type FloodSeverity = "extreme" | "severe" | "above_normal" | "no_flooding" | "unknown";
export type FloodTrend = "rise" | "fall" | "no_change" | "unknown";
export type FloodUnit = "m" | "m3/s" | "unknown";

export interface FloodThresholds {
  warning: number;
  danger: number;
  extreme?: number;
  unit: FloodUnit;
}

export interface FloodInundationMap {
  level: "high" | "medium" | "low";
  polygonId: string;
  type: "probability" | "depth" | "unknown";
}

/** Une jauge et son dernier statut de crue — un marqueur sur la carte. */
export interface FloodGauge {
  gaugeId: string;
  siteName: string;
  river?: string;
  ll: [number, number];
  source: string;
  qualityVerified: boolean;
  hasModel: boolean;
  severity: FloodSeverity;
  trend: FloodTrend;
  issuedTime: string | null;
  forecastStart: string | null;
  forecastEnd: string | null;
  thresholds: FloodThresholds | null;
  /** Le pic prévu sur la fenêtre, dans l'unité des seuils — lisible même quand les seuils manquent encore. */
  peak: number | null;
  inundationMaps: FloodInundationMap[];
}

export interface FloodForecastPoint {
  start: string;
  end: string;
  value: number;
}

export interface FloodForecast {
  gaugeId: string;
  issuedTime: string;
  unit: FloodUnit;
  thresholds: FloodThresholds | null;
  points: FloodForecastPoint[];
}

export type FloodProvider = "open-meteo-glofas" | "google-flood-hub";

export interface FloodFeedStatus {
  configured: boolean;
  /** GloFAS par Open-Meteo sans clé ; Google Flood Hub dès qu'une clé est posée sur le serveur. */
  provider: FloodProvider;
  source: string;
  region: string;
  fetchedAt: string | null;
  degraded: boolean;
  error: string | null;
  attribution: string;
}

/** Un polygone d'inondation de Flood Hub, en GeoJSON. */
export interface FloodPolygon {
  type: "Feature";
  properties: { polygonId: string };
  geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
}

// --- service morgue (miroir de l'API : sites, registre DVI, chaîne de garde) ---

export type MorgueLevel = "regional" | "city";
/** Nature d'un site : champ mortuaire, morgue temporaire, morgue hospitalière, camion réfrigéré. */
export type MorgueType = "field" | "temporary" | "hospital" | "truck";
export const MORGUE_TYPES: readonly MorgueType[] = ["hospital", "temporary", "field", "truck"];

export const DVI_STATUSES = ["unidentified", "in_progress", "identified", "released"] as const;
export type DviStatus = (typeof DVI_STATUSES)[number];
export const DVI_SAMPLES = ["dna", "dental", "fingerprint"] as const;
export type DviSample = (typeof DVI_SAMPLES)[number];

export type Sex = "m" | "f" | "unknown";
/** Mode d'identification retenu à la morgue. */
export type IdMethod = "dna" | "fingerprint" | "dental" | "body_mark";
export const ID_METHODS: readonly IdMethod[] = ["dna", "fingerprint", "dental", "body_mark"];

/** Identité d'une personne telle qu'on la connaît — chaque champ absent tant qu'il est inconnu. */
export interface PersonIdentity {
  lastName?: string;
  firstName?: string;
  cni?: string;
  sex?: Sex;
  age?: number;
}

export type VictimKind = "dead" | "injured" | "missing";
export const VICTIM_KINDS: readonly VictimKind[] = ["dead", "injured", "missing"];

/** Une victime nommée d'un incident — le bilan affiné par les intervenants ; un décédé porte sa morgue d'affectation (contrat OpenAPI). */
export type IncidentVictim = Schemas["IncidentVictim"];

/** Une étape de la chaîne de garde : datée, signée, d'où à où. */
export type CustodyStep = "recovered" | "hospital" | "transferred" | "received" | "released";
export interface CustodyEvent {
  at: string;
  step: CustodyStep;
  from?: string;
  to?: string;
  by: string;
  note?: string;
}

/** Un corps admis dans un site mortuaire, sous référence unique, avec son parcours d'identification et sa chaîne de garde. */
/** Une modification d'un dossier mortuaire, champ par champ. */
export interface RecordChange {
  at: string;
  by: string;
  fields: string[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface MortuaryRecord {
  id: string;
  mid: string;
  reference: string;
  incidentId?: string;
  foundAt?: string;
  sex?: "m" | "f" | "unknown";
  ageRange?: string;
  status: DviStatus;
  samples: DviSample[];
  identifiedAs?: string;
  releasedTo?: string;
  lastName?: string;
  firstName?: string;
  cni?: string;
  age?: number;
  /** Heure du décès (ISO), corrigée à la morgue ; absente = non connue. */
  deathAt?: string;
  idMethod?: IdMethod;
  identifiedAt?: string;
  identifiedBy?: string;
  note?: string;
  victimId?: string;
  origin?: { kind: "hospital" | "field"; id?: string; label: string };
  custody?: CustodyEvent[];
  /** Transfert annoncé, réception à confirmer par le site. */
  pendingReceipt?: boolean;
  admittedAt: string;
  updatedAt: string;
  /** Les modifications du dossier, signées : qui, quand, quels champs, avant → après. */
  history?: RecordChange[];
}
