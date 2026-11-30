import type { components } from "@/lib/api-client/openapi";
import type { Role } from "@/lib/roles";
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

export type Lang = "fr" | "ar" | "en";

/**
 * Type d'incident : identifiant du catalogue PARAMÉTRABLE servi par l'API
 * (/incident-types). Chaîne libre — la plateforme peut enregistrer de nouveaux
 * types sans modifier le code.
 */
export type IncidentType = string;

/** Définition d'un type d'incident (catalogue API : libellés trilingues + icône). */
export interface IncidentTypeDef {
  id: string;
  labels: { fr: string; ar: string; en: string };
  icon: string;
  builtin?: boolean;
}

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

/** Sous-type d'incident (libellés trilingues, servis par l'API). */
export interface SubIncidentTypeDef {
  id: string;
  labels: { fr: string; ar: string; en: string };
}

/** Catalogue des sous-types + mapping par type d'incident principal. */
export interface SubIncidentCatalog {
  types: SubIncidentTypeDef[];
  byParent: Record<string, string[]>;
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

export interface VehRoute {
  id: string;
  label: string;
  kind: string;
  /** unités de progression par seconde */
  speed: number;
  route: [number, number][];
}

// --- Communications ------------------------------------------------------

export type ChannelKind = "text" | "voice";

export interface Channel {
  id: string;
  name: string;
  kind: ChannelKind;
  topic?: string;
  /**
   * Matricules autorisés. ABSENT = canal OUVERT (les canaux thématiques
   * historiques) ; DÉFINI = canal restreint à cette liste.
   */
  members?: string[];
  /** Incident porteur, pour les canaux nés d'une déclaration. */
  incidentId?: string;
  archived?: boolean;
  /** Conversation directe entre deux comptes — servie à ses deux membres seulement. */
  direct?: boolean;
  /** Les deux correspondants d'une conversation directe (le nom servi est déjà celui de l'autre). */
  correspondents?: { matricule: string; nom: string }[];
}

/** Compte joignable, tel que l'annuaire du centre de communication le rend. */
export interface DirectoryEntry {
  matricule: string;
  nom: string;
  grade?: string;
  roles: string[];
}

export interface CommCategory {
  id: string;
  name: string;
  chans: Channel[];
}

/** Pièce jointe d'un message — le contenu vit côté serveur (lot COMMS). */
export interface CommAttachment {
  id: string;
  name: string;
  mime: string;
  bytes: number;
}

export interface CommMessage {
  id: number;
  /** Nom affiché de l'auteur. */
  who: string;
  /** MATRICULE de l'auteur — c'est lui, et non le nom, qui dit si le message est le nôtre. */
  author?: string;
  initials: string;
  /** classes Tailwind pour l'avatar */
  av: string;
  time: string;
  txt: string;
  mine?: boolean;
  /** Absente pour un message de texte seul — la majorité. */
  attachment?: CommAttachment;
  /** Accusés d'une conversation directe : qui a reçu, qui a lu (matricules) — les coches en découlent. */
  deliveredBy?: string[];
  readBy?: string[];
}

/**
 * Qui tient quoi — une ligne par (entité, titulaire) ou (incident, poste
 * déployé). Miroir de l'API ; l'état de connexion vient de la présence.
 */
export interface Responsible {
  kind: "hospital" | "unit" | "shelter" | "morgue" | "equipment" | "incident";
  entityId: string;
  role: Role;
  matricule: string;
  nom: string;
  grade?: string;
}

/** Une alerte adressée au compte (incident déclaré dans sa région…). Miroir de l'API. */
/** Ce que toute alerte adressée porte (miroir de l'API). */
interface NoticeBase {
  id: string;
  at: string;
}

/** L'incident déclaré dans la région du compte — de quoi centrer la carte dessus. */
export interface IncidentNotice extends NoticeBase {
  kind: "incident_declared";
  incidentId: string;
  titre: string;
  region: string;
  ll: [number, number];
  sev: string;
  type: string;
}

/** Un compte a oublié son mot de passe : l'administration doit lui régénérer un code provisoire. */
export interface PasswordResetNotice extends NoticeBase {
  kind: "password_reset_requested";
  userId: string;
  matricule: string;
  nom: string;
}

/** Une alerte adressée — discriminée par `kind`, pour que la cloche sache où mener. */
export type Notice = IncidentNotice | PasswordResetNotice;

/** Natures de poste posables sur la carte d'une opération (miroir de l'API). */
export type PostKind = "opcom" | "tacom" | "bluecell" | "greencell" | "orangecell" | "shelter" | "equipment";

/** Un compte déployable (PC, cellule) et l'opération qu'il sert déjà — miroir de `/deployable-posts`. */
export interface DeployableAccount {
  matricule: string;
  nom: string;
  grade?: string;
  roles: string[];
  currentIncidentId: string | null;
}

/** Un compte réellement connecté, tel que le flux temps réel le rapporte. */
export interface PresenceUser {
  matricule: string;
  role: string;
  /** Nombre de flux ouverts : deux onglets font UN présent, pas deux. */
  sessions: number;
  since: string;
}

export interface Member {
  n: string;
  g: string;
  av: string;
  initials: string;
}

export interface Province {
  v: string;
  region: string;
  x: number;
  y: number;
  /** Coordonnées géographiques du chef-lieu [lng, lat] */
  ll?: [number, number];
}

/** Ville / commune (référentiel de localisation fine, API /reference). */
export interface City {
  v: string;
  /** Province ou préfecture de rattachement — nom exact d'une `Province.v`. */
  province: string;
  region: string;
  ll: [number, number];
}

/** Statistiques de commandement servies par l'API (/dashboard/stats). */
export interface DashStats {
  evolution: { d: string; opened: number; closed: number }[];
  severity: { high: number; medium: number; low: number };
  status: { open: number; prog: number; closed: number };
  casualties: {
    dead: number; injured: number; missing: number; rescued: number;
    /** Champs optionnels (NRBC / épidémiologique) */
    infected?: number;
    exposed?: number;
    contaminated?: number;
  };
  hospitals: { id: string; nom: string; ville: string; kind?: HospitalKind; occPct: number; icuPct: number }[];
  units: { total: number; deployed: number; ready: number; avgReadiness: number };
}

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

/** Une victime nommée d'un incident — le bilan affiné par les intervenants ; un décédé porte sa morgue d'affectation. */
export interface IncidentVictim extends PersonIdentity {
  id: string;
  incidentId: string;
  kind: VictimKind;
  note?: string;
  deathAt?: string;
  morgueId?: string;
  recordId?: string;
  hospitalId?: string;
  lastSeen?: string;
  createdAt: string;
  updatedAt: string;
  by: string;
}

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
