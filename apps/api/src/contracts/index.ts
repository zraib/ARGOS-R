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
  Hospital,
  HospitalWard,
  Incident,
  IncidentDeleted,
  IncidentPost,
  IncidentVictim,
  MissingSitreps,
  MissingSitrepView,
  MorgueSite,
  MortuaryRecord,
  Shelter,
  SitrepView,
  SitrepList,
  Unit,
} from "@/modules/domain/domain.types";
import type { Deleted, Ok } from "@/contracts/common";
import type { EquipItem } from "@/modules/domain/catalog.data";
import type { Catalog } from "@/modules/domain/catalog.service";
import type { ChannelThread, ChannelView, CommsView, FlashRecipient, MessageHit, MessageView, SignalApplied } from "@/modules/comms/application/comms.service";
import type { Contact } from "@/modules/comms/infrastructure/seats";
import type { DeployablePost, DeployedPost, DeploymentChange } from "@/modules/domain/deployment.service";
import type { StandingItem } from "@/modules/domain/closing.service";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { Reference } from "@/modules/domain/domain.service";
import type { IncidentTypeDef } from "@/modules/domain/incident-types.service";
import type { SubIncidentCatalog } from "@/modules/domain/sub-incident-types.service";
import type { FloodFeedStatus, FloodForecast, FloodGauge, FloodPolygon } from "@/modules/domain/flood.service";
import type { SeismicEvent } from "@/modules/domain/seismic.service";
import type { SeismicAlertConfig, SeismicNotification } from "@/modules/domain/seismic-alerts.service";
import type { WeatherCity, WeatherForecastAnswer, WeatherGridSeries } from "@/modules/domain/weather.service";
import type { Notice, Presence } from "@/modules/realtime/realtime.service";
import type { Attachment } from "@/modules/realtime/attachments.service";
import type { Responsible } from "@/shared/responsibilities";
import type { LeadCandidate } from "@/shared/leads";
import type {
  CreatedAccount,
  ManagedUserPublic,
  OwnProfile,
  RoleFeatureSet,
  RoleFeatures,
  TempCode,
  UpdatedProfile,
  UserDeleted,
} from "@/modules/iam/users.service";
import type { AccessToken, LoginSession } from "@/modules/iam/auth.controller";
import type { RoleDef } from "@/modules/iam/iam.service";
import type { MyAccess } from "@/modules/iam/iam.controller";
import type { PermissionName } from "@/shared/permissions";
import type { FeatureFlags } from "@/modules/flags/flags.repository";
import type { AuditEntry } from "@/modules/audit/audit.repository";
import type { AuditVerification } from "@/modules/audit/audit.service";
import type { HealthStatus } from "@/modules/health/health.controller";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import type { MissionList } from "@/modules/missions/application/mission.service";
import type { OrderView } from "@/modules/orders/http/orders.controller";
import type { OrderSummary } from "@/modules/orders/application/order.service";
import type { MyTracker, TrackerView } from "@/modules/tracking/tracking.types";
import type { TrackedAircraft } from "@/modules/aviation/aircraft.types";
import type { AircraftStates } from "@/modules/aviation/aviation.service";
import type { PlumeView, Substance, SubstanceList } from "@/modules/nrbc/nrbc.types";
import type { SubstanceLibrary } from "@/modules/nrbc/nrbc.service";
import type { CareChainView } from "@/modules/incident-dashboard/care-chain";
import type { IncidentDashboard } from "@/modules/incident-dashboard/incident-dashboard.service";
import type {
  AssistantAnswer,
  AssistantModelList,
  AssistantSettingsView,
  AssistantStatus,
  AssistantStreamEvent,
} from "@/modules/assistant/domain/views";
import type { OrsecBoardView } from "@/modules/orsec/application/orsec.service";
import type { PointView, PointsBoardView } from "@/modules/points/application/points.service";
import type { ReleaseView, ReleasesBoardView } from "@/modules/releases/application/releases.service";
import type { ExercisePass, ExercisesBoardView, ExerciseView } from "@/modules/exercises/application/exercises.service";
import type { BriefingView, BriefingsBoardView, BriefingsIndexView } from "@/modules/briefings/application/briefings.service";
import type { LogEntryView, LogbookView } from "@/modules/logbook/application/logbook.service";
import type { SketchView, SketchesBoardView } from "@/modules/sketches/application/sketches.service";
import type { TracingView, TracingsBoardView } from "@/modules/tracings/application/tracings.service";
import type { SignalView, SignalsBoardView } from "@/modules/signals/application/signals.service";
import type { DamageBoardView } from "@/modules/damage/application/damage.service";
import type { PlansRegisterView } from "@/modules/plans/application/plans.service";
import type { ScenariosRegisterView } from "@/modules/simulations/application/scenarios.service";
import type { TrialReport } from "@/modules/simulations/domain/trial";
import type { ArrivalsView } from "@/modules/families/application/arrivals.service";
import type { HouseholdsView } from "@/modules/families/application/households.service";
import type { RelativesBoardView } from "@/modules/families/application/relatives.service";
import type { Hit as TraceHit } from "@/modules/families/domain/relatives";
import type { TriageBoardView } from "@/modules/triage/application/triage.service";
import type { BedOption } from "@/modules/triage/domain/beds";
import type { IcsBoardView } from "@/modules/ics/application/ics.service";
import type { ProjectionsView, QuakeImpactView, QuakesView, RegionForecastView, WatchView } from "@/modules/anticipation/application/anticipation.service";
import type { CapacityHistoryView } from "@/modules/capacity-history/application/capacity-history.service";
import type { AnalyticsView } from "@/modules/analytics/application/analytics.service";
import type { DispatchBoardView, EntityRequestsView } from "@/modules/dispatch/application/dispatch.service";
import type { InventoryBoardView } from "@/modules/inventory/application/inventory.service";
import type { MembersView, VehiclesView } from "@/modules/roster/application/roster.service";
import type {
  EngagementsBoardView,
  MeansDirectoryView,
  PeopleDirectoryView,
  PersonProfileView,
  VehicleProfileView,
} from "@/modules/engagements/application/engagements.service";
import type { FieldBoardView, FieldHospital, FieldRecordView } from "@/modules/field-hospitals/application/field-hospitals.service";
import type { FieldStockView } from "@/modules/field-stock/application/field-stock.service";
import type { TransportBoardView, TransportMovement } from "@/modules/transport/application/transport.service";
import type { CopilotStreamEvent } from "@/modules/assistant/application/copilot.service";
import type { CopilotLayer1 } from "@/modules/assistant/copilot";
import type { VoiceBoardView, VoiceJoined, VoiceRoomView } from "@/modules/voice/application/voice.service";

export interface ContractTypes {
  AccessToken: AccessToken;
  AircraftStates: AircraftStates;
  AlertLevel: AlertLevel;
  AnalyticsView: AnalyticsView;
  AssistantAnswer: AssistantAnswer;
  AssistantModelList: AssistantModelList;
  AssistantSettingsView: AssistantSettingsView;
  AssistantStatus: AssistantStatus;
  AssistantStreamEvent: AssistantStreamEvent;
  CopilotLayer1: CopilotLayer1;
  CopilotStreamEvent: CopilotStreamEvent;
  Attachment: Attachment;
  AuditEntry: AuditEntry;
  AuditVerification: AuditVerification;
  MyAccess: MyAccess;
  CapacityHistoryView: CapacityHistoryView;
  WatchView: WatchView;
  RegionForecastView: RegionForecastView;
  ProjectionsView: ProjectionsView;
  QuakesView: QuakesView;
  QuakeImpactView: QuakeImpactView;
  Catalog: Catalog;
  ChannelThread: ChannelThread;
  ChannelView: ChannelView;
  CommsView: CommsView;
  Contact: Contact;
  CreatedAccount: CreatedAccount;
  DamageBoardView: DamageBoardView;
  DashStats: DashStats;
  Deleted: Deleted;
  DeployablePost: DeployablePost;
  DeployedPost: DeployedPost;
  DeploymentChange: DeploymentChange;
  EquipItem: EquipItem;
  FeatureFlags: FeatureFlags;
  FeedItem: FeedItem;
  FieldHospital: FieldHospital;
  FloodFeedStatus: FloodFeedStatus;
  FloodForecast: FloodForecast;
  FloodGauge: FloodGauge;
  FloodPolygon: FloodPolygon;
  HealthStatus: HealthStatus;
  Hospital: Hospital;
  HospitalWard: HospitalWard;
  IcsBoardView: IcsBoardView;
  DispatchBoardView: DispatchBoardView;
  EntityRequestsView: EntityRequestsView;
  EngagementsBoardView: EngagementsBoardView;
  InventoryBoardView: InventoryBoardView;
  MeansDirectoryView: MeansDirectoryView;
  MembersView: MembersView;
  VehiclesView: VehiclesView;
  FieldBoardView: FieldBoardView;
  FieldRecordView: FieldRecordView;
  FieldStockView: FieldStockView;
  Incident: Incident;
  IncidentDashboard: IncidentDashboard;
  CareChainView: CareChainView;
  StandingItem: StandingItem;
  IncidentDeleted: IncidentDeleted;
  IncidentPost: IncidentPost;
  IncidentTypeDef: IncidentTypeDef;
  IncidentVictim: IncidentVictim;
  LoginSession: LoginSession;
  ManagedUserPublic: ManagedUserPublic;
  MissingSitreps: MissingSitreps;
  MissingSitrepView: MissingSitrepView;
  MissionList: MissionList;
  MissionSnapshot: MissionSnapshot;
  MorgueSite: MorgueSite;
  MortuaryRecord: MortuaryRecord;
  MyTracker: MyTracker;
  Notice: Notice;
  Ok: Ok;
  OrderView: OrderView;
  OrderSummary: OrderSummary;
  OrsecBoardView: OrsecBoardView;
  OwnProfile: OwnProfile;
  PermissionName: PermissionName;
  PeopleDirectoryView: PeopleDirectoryView;
  PersonProfileView: PersonProfileView;
  PlansRegisterView: PlansRegisterView;
  ScenariosRegisterView: ScenariosRegisterView;
  TrialReport: TrialReport;
  PlumeView: PlumeView;
  Presence: Presence;
  Reference: Reference;
  Responsible: Responsible;
  LeadCandidate: LeadCandidate;
  RoleDef: RoleDef;
  RoleFeatures: RoleFeatures;
  RoleFeatureSet: RoleFeatureSet;
  SeismicAlertConfig: SeismicAlertConfig;
  SeismicEvent: SeismicEvent;
  SeismicNotification: SeismicNotification;
  Shelter: Shelter;
  FlashRecipient: FlashRecipient;
  MessageHit: MessageHit;
  MessageView: MessageView;
  SignalApplied: SignalApplied;
  SignalView: SignalView;
  PointView: PointView;
  PointsBoardView: PointsBoardView;
  ReleaseView: ReleaseView;
  ReleasesBoardView: ReleasesBoardView;
  ExerciseView: ExerciseView;
  ExercisesBoardView: ExercisesBoardView;
  ExercisePass: ExercisePass;
  LogEntryView: LogEntryView;
  LogbookView: LogbookView;
  BriefingView: BriefingView;
  BriefingsBoardView: BriefingsBoardView;
  BriefingsIndexView: BriefingsIndexView;
  SketchView: SketchView;
  SketchesBoardView: SketchesBoardView;
  TracingView: TracingView;
  TracingsBoardView: TracingsBoardView;
  SignalsBoardView: SignalsBoardView;
  SitrepView: SitrepView;
  SitrepList: SitrepList;
  SubIncidentCatalog: SubIncidentCatalog;
  Substance: Substance;
  SubstanceLibrary: SubstanceLibrary;
  SubstanceList: SubstanceList;
  TempCode: TempCode;
  TrackedAircraft: TrackedAircraft;
  TrackerView: TrackerView;
  TransportBoardView: TransportBoardView;
  TransportMovement: TransportMovement;
  VoiceBoardView: VoiceBoardView;
  VoiceJoined: VoiceJoined;
  VoiceRoomView: VoiceRoomView;
  ArrivalsView: ArrivalsView;
  HouseholdsView: HouseholdsView;
  RelativesBoardView: RelativesBoardView;
  TraceHit: TraceHit;
  TriageBoardView: TriageBoardView;
  BedOption: BedOption;
  Unit: Unit;
  UpdatedProfile: UpdatedProfile;
  UserDeleted: UserDeleted;
  VehicleProfileView: VehicleProfileView;
  WeatherCity: WeatherCity;
  WeatherForecastAnswer: WeatherForecastAnswer;
  WeatherGridSeries: WeatherGridSeries;
}

export type ContractName = keyof ContractTypes;
