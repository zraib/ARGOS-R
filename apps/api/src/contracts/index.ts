// ============================================================================
// ARGOS — contrat des RÉPONSES de l'API
//
// `ContractTypes` est LA liste : chaque entrée devient un schéma OpenAPI
// (`components.schemas.<Nom>`). `npm run contract:schemas` la traduit en JSON
// Schema dans `schemas.generated.ts` ; `@ApiReturns("<Nom>")` la rattache à
// une route, et le compilateur vérifie que la route renvoie bien ce type. Le
// client web en tire ses types par `npm run contract:sync` : le poste ne
// recopie plus les formes de l'API à la main.
//
// Ajouter un type : une ligne ici, `npm run contract:schemas`, puis
// `@ApiReturns` sur les routes qui le renvoient et `npm run contract:sync`.
// ============================================================================

import type {
  AlertLevel,
  FeedItem,
  FieldHospital,
  Hospital,
  HospitalWard,
  Incident,
  IncidentDeleted,
  IncidentPost,
  IncidentVictim,
  MissingSitreps,
  MorgueSite,
  MortuaryRecord,
  QueueItem,
  Shelter,
  Sitrep,
  SitrepList,
  TransportMovement,
  Unit,
} from "@/modules/domain/domain.types";
import type { Deleted, Ok } from "@/contracts/common";
import type { EquipItem } from "@/modules/domain/catalog.data";
import type { Catalog } from "@/modules/domain/catalog.service";
import type { Channel, CommCategory, CommMessage, CommsView, DirectoryEntry, SignalApplied } from "@/modules/domain/comms.service";
import type { DeployablePost, DeployedPost, DeploymentChange } from "@/modules/domain/deployment.service";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { Reference } from "@/modules/domain/domain.service";
import type { RiskEnvelope } from "@/modules/domain/risk.service";
import type { IncidentTypeDef } from "@/modules/domain/incident-types.service";
import type { SubIncidentCatalog } from "@/modules/domain/sub-incident-types.service";
import type { FloodFeedStatus, FloodForecast, FloodGauge, FloodPolygon } from "@/modules/domain/flood.service";
import type { SeismicEvent } from "@/modules/domain/seismic.service";
import type { SeismicAlertConfig, SeismicNotification } from "@/modules/domain/seismic-alerts.service";
import type { WeatherCity, WeatherForecastAnswer, WeatherGridSeries } from "@/modules/domain/weather.service";
import type { Notice, Presence } from "@/modules/realtime/realtime.service";
import type { Attachment } from "@/modules/realtime/attachments.service";
import type { Responsible } from "@/shared/responsibilities";
import type { CreatedAccount, ManagedUserPublic, RoleFeatures, TempCode } from "@/modules/iam/users.service";

export interface ContractTypes {
  AlertLevel: AlertLevel;
  Attachment: Attachment;
  Catalog: Catalog;
  Channel: Channel;
  CommCategory: CommCategory;
  CommMessage: CommMessage;
  CommsView: CommsView;
  CreatedAccount: CreatedAccount;
  DashStats: DashStats;
  Deleted: Deleted;
  DeployablePost: DeployablePost;
  DeployedPost: DeployedPost;
  DeploymentChange: DeploymentChange;
  DirectoryEntry: DirectoryEntry;
  EquipItem: EquipItem;
  FeedItem: FeedItem;
  FieldHospital: FieldHospital;
  FloodFeedStatus: FloodFeedStatus;
  FloodForecast: FloodForecast;
  FloodGauge: FloodGauge;
  FloodPolygon: FloodPolygon;
  Hospital: Hospital;
  HospitalWard: HospitalWard;
  Incident: Incident;
  IncidentDeleted: IncidentDeleted;
  IncidentPost: IncidentPost;
  IncidentTypeDef: IncidentTypeDef;
  IncidentVictim: IncidentVictim;
  ManagedUserPublic: ManagedUserPublic;
  MissingSitreps: MissingSitreps;
  MorgueSite: MorgueSite;
  MortuaryRecord: MortuaryRecord;
  Notice: Notice;
  Ok: Ok;
  Presence: Presence;
  QueueItem: QueueItem;
  Reference: Reference;
  Responsible: Responsible;
  RiskEnvelope: RiskEnvelope;
  RoleFeatures: RoleFeatures;
  SeismicAlertConfig: SeismicAlertConfig;
  SeismicEvent: SeismicEvent;
  SeismicNotification: SeismicNotification;
  Shelter: Shelter;
  SignalApplied: SignalApplied;
  Sitrep: Sitrep;
  SitrepList: SitrepList;
  SubIncidentCatalog: SubIncidentCatalog;
  TempCode: TempCode;
  TransportMovement: TransportMovement;
  Unit: Unit;
  WeatherCity: WeatherCity;
  WeatherForecastAnswer: WeatherForecastAnswer;
  WeatherGridSeries: WeatherGridSeries;
}

export type ContractName = keyof ContractTypes;
