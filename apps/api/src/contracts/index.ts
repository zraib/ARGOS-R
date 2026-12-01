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
  HospitalWard,
  Incident,
  IncidentDeleted,
  IncidentPost,
  IncidentVictim,
  MorgueSite,
  MortuaryRecord,
  QueueItem,
  Shelter,
  TransportMovement,
  Unit,
} from "@/modules/domain/domain.types";
import type { Deleted, Ok } from "@/contracts/common";
import type { EquipItem } from "@/modules/domain/catalog.data";
import type { Catalog } from "@/modules/domain/catalog.service";
import type { CommsView } from "@/modules/domain/comms.service";
import type { DeployablePost, DeployedPost, DeploymentChange } from "@/modules/domain/deployment.service";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { Reference } from "@/modules/domain/domain.service";
import type { RiskEnvelope } from "@/modules/domain/risk.service";
import type { IncidentTypeDef } from "@/modules/domain/incident-types.service";
import type { SubIncidentCatalog } from "@/modules/domain/sub-incident-types.service";
import type { Notice } from "@/modules/realtime/realtime.service";
import type { Responsible } from "@/shared/responsibilities";
import type { CreatedAccount, ManagedUserPublic, RoleFeatures, TempCode } from "@/modules/iam/users.service";

export interface ContractTypes {
  Catalog: Catalog;
  CommsView: CommsView;
  CreatedAccount: CreatedAccount;
  DashStats: DashStats;
  Deleted: Deleted;
  DeployablePost: DeployablePost;
  DeployedPost: DeployedPost;
  DeploymentChange: DeploymentChange;
  EquipItem: EquipItem;
  FeedItem: FeedItem;
  FieldHospital: FieldHospital;
  Hospital: Hospital;
  HospitalWard: HospitalWard;
  Incident: Incident;
  IncidentDeleted: IncidentDeleted;
  IncidentPost: IncidentPost;
  IncidentTypeDef: IncidentTypeDef;
  IncidentVictim: IncidentVictim;
  ManagedUserPublic: ManagedUserPublic;
  MorgueSite: MorgueSite;
  MortuaryRecord: MortuaryRecord;
  Notice: Notice;
  Ok: Ok;
  QueueItem: QueueItem;
  Reference: Reference;
  Responsible: Responsible;
  RiskEnvelope: RiskEnvelope;
  RoleFeatures: RoleFeatures;
  Shelter: Shelter;
  SubIncidentCatalog: SubIncidentCatalog;
  TempCode: TempCode;
  TransportMovement: TransportMovement;
  Unit: Unit;
}

export type ContractName = keyof ContractTypes;
