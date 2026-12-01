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
  FeedItem,
  FieldHospital,
  Hospital,
  Incident,
  IncidentDeleted,
  IncidentPost,
  IncidentVictim,
  MorgueSite,
  QueueItem,
  Shelter,
  TransportMovement,
  Unit,
} from "@/modules/domain/domain.types";
import type { Deleted, Ok } from "@/contracts/common";
import type { CommsView } from "@/modules/domain/comms.service";
import type { DeployablePost, DeployedPost, DeploymentChange } from "@/modules/domain/deployment.service";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { Reference } from "@/modules/domain/domain.service";
import type { IncidentTypeDef } from "@/modules/domain/incident-types.service";
import type { SubIncidentCatalog } from "@/modules/domain/sub-incident-types.service";
import type { Notice } from "@/modules/realtime/realtime.service";
import type { Responsible } from "@/shared/responsibilities";
import type { CreatedAccount, ManagedUserPublic, RoleFeatures, TempCode } from "@/modules/iam/users.service";
import type { MissionSnapshot } from "@/modules/missions/domain/mission";
import type { MissionList } from "@/modules/missions/application/mission.service";
import type { OrderSnapshot } from "@/modules/orders/domain/order";
import type { OrderSummary } from "@/modules/orders/application/order.service";
import type { MyTracker, Tracker } from "@/modules/tracking/tracking.types";
import type { TrackedAircraft } from "@/modules/aviation/aircraft.types";
import type { AircraftStates } from "@/modules/aviation/aviation.service";
import type { PlumeView, Substance, SubstanceList } from "@/modules/nrbc/nrbc.types";
import type { SubstanceLibrary } from "@/modules/nrbc/nrbc.service";
import type { IncidentDashboard } from "@/modules/incident-dashboard/incident-dashboard.service";

export interface ContractTypes {
  AircraftStates: AircraftStates;
  CommsView: CommsView;
  CreatedAccount: CreatedAccount;
  DashStats: DashStats;
  Deleted: Deleted;
  DeployablePost: DeployablePost;
  DeployedPost: DeployedPost;
  DeploymentChange: DeploymentChange;
  FeedItem: FeedItem;
  FieldHospital: FieldHospital;
  Hospital: Hospital;
  Incident: Incident;
  IncidentDashboard: IncidentDashboard;
  IncidentDeleted: IncidentDeleted;
  IncidentPost: IncidentPost;
  IncidentTypeDef: IncidentTypeDef;
  IncidentVictim: IncidentVictim;
  ManagedUserPublic: ManagedUserPublic;
  MissionList: MissionList;
  MissionSnapshot: MissionSnapshot;
  MorgueSite: MorgueSite;
  MyTracker: MyTracker;
  Notice: Notice;
  Ok: Ok;
  OrderSnapshot: OrderSnapshot;
  OrderSummary: OrderSummary;
  PlumeView: PlumeView;
  QueueItem: QueueItem;
  Reference: Reference;
  Responsible: Responsible;
  RoleFeatures: RoleFeatures;
  Shelter: Shelter;
  SubIncidentCatalog: SubIncidentCatalog;
  Substance: Substance;
  SubstanceLibrary: SubstanceLibrary;
  SubstanceList: SubstanceList;
  TempCode: TempCode;
  TrackedAircraft: TrackedAircraft;
  Tracker: Tracker;
  TransportMovement: TransportMovement;
  Unit: Unit;
}

export type ContractName = keyof ContractTypes;
