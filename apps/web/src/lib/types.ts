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
/** Une entité que le compte connecté tient, nommée par le serveur (ADR 0058). */
export type MyEntity = Schemas["HeldEntity"];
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
/** Statistiques de commandement (`/dashboard/stats`). */
export type DashStats = Schemas["DashStats"];
/** Un canal tel que ce compte le voit (contrat OpenAPI, `GET /comms`, ADR 0052). */
export type Channel = Schemas["ChannelView"];
export type ChannelKind = Channel["kind"];
/** Ce qui nomme un canal de conduite ; l'écran le traduit. */
export type ChannelKey = NonNullable<Channel["key"]>;
/** À qui un canal est ouvert : militaires, civils, ou les deux. */
export type ChannelAudience = Channel["audience"];
export type CommsView = Schemas["CommsView"];
export type ChannelInvitation = CommsView["invitations"][number];
/** Un message Flash qui attend l'accusé de ce compte (ADR 0053). */
export type FlashAlert = CommsView["flashes"][number];
/** Un destinataire d'un Flash ; `at` absent : on l'attend encore. */
export type FlashRecipient = Schemas["FlashRecipient"];
/** Un canal ouvert : ses messages, ceux qui y sont, jusqu'où ils ont lu. */
export type ChannelThread = Schemas["ChannelThread"];
export type ChannelMember = ChannelThread["members"][number];
export type ChannelMessage = Schemas["MessageView"];
/** Pièce jointe d'un message — le contenu vit côté serveur. */
export type ChannelAttachment = NonNullable<ChannelMessage["attachment"]>;
export type MessageHit = Schemas["MessageHit"];
/** Un compte que l'on peut joindre, avec sa fonction, sa région et son opération. */
export type Contact = Schemas["Contact"];
/** Fiche d'une pièce jointe versée, telle que `POST /comms/attachments` la rend (contrat OpenAPI). */
export type UploadedAttachment = Schemas["Attachment"];
/** Qui tient quoi : titulaire d'une entité affectée ou d'un poste déployé. */
export type Responsible = Schemas["Responsible"];
export type AlertLevelChange = Schemas["AlertLevelChange"];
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


/** Entité en retard de compte rendu (contrat OpenAPI, `/sitreps/missing`). */
export type MissingSitrep = Schemas["MissingSitrepView"];

// --- Missions : la boucle fermée (ADR 0007, docs/08-workflow-operationnel.md) ---

/** Mission telle que servie par l'API (contrat OpenAPI), avec les gestes qu'elle offre à ce compte. */
export type Mission = Schemas["MissionView"];
/** Ce qu'un compte peut faire d'une mission, à l'instant. */
export type MissionGesture = Mission["gestures"][number];
/** Nature de la boucle. Le cycle de vie est le même pour les trois. */
export type MissionKind = Mission["kind"];
/** États de la boucle. */
export type MissionState = Mission["state"];
/** Jalons d'exécution. */
export type MissionMilestoneKey = Schemas["Milestone"]["key"];
/** Partie prenante (émetteur ou destinataire). */
export type MissionParty = Schemas["Party"];

/** Familles de menace NRBC (volet déclaratif d'un incident de type nrbc). */
export type NrbcFamily = "N" | "R" | "B" | "C";

/** Substance chimique du catalogue API (contrat OpenAPI). */
export type NrbcSubstance = Schemas["Substance"];
/** Zone du panache : propriétés portées par chaque Feature GeoJSON de l'API. */
export type NrbcPlumeZoneProps = Schemas["PlumeZoneProps"];
/** Panache estimé d'un incident NRBC (réponse /nrbc/plume/:id, contrat OpenAPI). */
export type NrbcPlume = Schemas["PlumeView"];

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

// --- Postes et présence --------------------------------------------------
/** Natures de poste posables sur la carte d'une opération (miroir de l'API). */
export type PostKind = "pco_operations" | "pct_chef" | "pct_securite" | "pct_operations" | "pct_logistique" | "far_chef" | "shelter" | "equipment";

/** Un poste occupé sur une opération (contrat OpenAPI, `/incidents/{id}/deployments`). */
export type DeployedPost = Schemas["DeployedPost"];
/** Un compte déployable (PC, cellule) et l'opération qu'il sert déjà (contrat OpenAPI, `/deployable-posts`). */
export type DeployableAccount = Schemas["DeployablePost"];

/** Un compte réellement connecté, tel que le flux temps réel le rapporte (contrat OpenAPI). */
export type PresenceUser = Schemas["PresenceUser"];

// --- Flux externes : sismologie (EMSC) & météo (Open-Meteo) --------------
// Contrats stables servis par l'API (proxy souverain, voir docs/adr/0002).

/** Séisme normalisé depuis le CSEM/EMSC (API /seismic/events). */
export type SeismicEvent = Schemas["SeismicEvent"];
/** Ville sélectionnable pour la météo (API /weather/cities). */
export type WeatherCity = Schemas["WeatherCity"];
/** Conditions actuelles (API /weather/forecast). */
export type WeatherNow = Schemas["WeatherNow"];
/** Prévision journalière (API /weather/forecast). */
export type WeatherDay = Schemas["WeatherDay"];
/** Prévisions météo pour un point (API /weather/forecast). */
export type WeatherForecast = Schemas["WeatherForecast"];
/** Série horaire d'un point de la grille météo (API /weather/grid). */
export type WeatherGridPoint = Schemas["WeatherGridPointSeries"];
/** Grille météo animée : heures de prévision partagées + points (row-major). */
export type WeatherGridSeries = Schemas["WeatherGridSeries"];

// --- Alertes sismiques (configuration serveur) ---------------------------

/** Autorité notifiée (SMS + e-mail) lors d'un séisme national ≥ seuil. */
export type AuthorityContact = Schemas["AuthorityContact"];
/** Configuration des alertes sismiques (GET/PATCH /seismic/alert-config). */
export type SeismicAlertConfig = Schemas["SeismicAlertConfig"];
/** Trace d'un envoi SMS/e-mail aux autorités (historique serveur). */
export type SeismicNotification = Schemas["SeismicNotification"];

// --- Sélection sur la carte opérationnelle -------------------------------

export type MarkerKind = "unit" | "hosp" | "inc" | "veh" | "field" | "acft" | "post" | "morgue" | "shelter" | "trace" | "track";

// --- suivi aérien (feux de forêt) ---
// Types du module `aviation` de l'API (contrat OpenAPI). Le poste de
// commandement ne suit que les aéronefs qu'un opérateur a explicitement inscrits.

export type AircraftRole = Schemas["AircraftRole"];
export type AircraftCodeKind = Schemas["AircraftCodeKind"];
export type TrackingStatus = Schemas["TrackingStatus"];
export type TrackedAircraft = Schemas["TrackedAircraft"];
export type AircraftPosition = Schemas["AircraftPosition"];
export type TrackedAircraftState = Schemas["TrackedAircraftState"];

export interface MapSelection {
  kind: MarkerKind;
  id: string;
}

// --- crues : Google Flood Hub, servi par l'API (ADR 0010) --------------------
// Contrat du courtier `flood.service.ts` (OpenAPI). Le navigateur ne voit
// jamais Google : jauges, statuts, prévisions et polygones viennent de l'API.

export type FloodSeverity = Schemas["FloodSeverity"];
export type FloodTrend = Schemas["FloodTrend"];
export type FloodUnit = Schemas["FloodUnit"];
export type FloodThresholds = Schemas["FloodThresholds"];
export type FloodInundationMap = Schemas["FloodInundationMap"];
/** Une jauge et son dernier statut de crue — un marqueur sur la carte. */
export type FloodGauge = Schemas["FloodGauge"];
export type FloodForecastPoint = Schemas["FloodForecastPoint"];
export type FloodForecast = Schemas["FloodForecast"];
export type FloodProvider = Schemas["FloodProvider"];
export type FloodFeedStatus = Schemas["FloodFeedStatus"];
/** Un polygone d'inondation de Flood Hub, en GeoJSON. */
export type FloodPolygon = Schemas["FloodPolygon"];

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

/** L'autorité qui signe l'identité d'un corps. */
export type IdAuthority = NonNullable<Schemas["MortuaryRecord"]["idAuthority"]>;
export const ID_AUTHORITIES: readonly IdAuthority[] = ["prosecutor", "forensic_police"];

/** Les pertes militaires d'une opération, comptées à part du bilan. */
export type MilitaryLosses = Schemas["MilitaryLosses"];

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
export type CustodyEvent = Schemas["CustodyEvent"];

/** Une modification d'un dossier mortuaire, champ par champ (contrat OpenAPI). */
export type RecordChange = Schemas["RecordChange"];

/** Un corps admis dans un site mortuaire, sous référence unique, avec son parcours d'identification et sa chaîne de garde (contrat OpenAPI). */
export type MortuaryRecord = Schemas["MortuaryRecord"];
