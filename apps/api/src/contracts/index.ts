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
import type { AuthUser } from "@/common/types/auth-user";
import type { PermissionName } from "@/shared/permissions";
import type { FeatureFlags } from "@/modules/flags/flags.repository";
import type { AuditEntry } from "@/modules/audit/audit.repository";
import type { AuditVerification } from "@/modules/audit/audit.service";
import type { HealthStatus } from "@/modules/health/health.controller";

export interface ContractTypes {
  AccessToken: AccessToken;
  AuditEntry: AuditEntry;
  AuditVerification: AuditVerification;
  AuthUser: AuthUser;
  CommsView: CommsView;
  CreatedAccount: CreatedAccount;
  DashStats: DashStats;
  Deleted: Deleted;
  DeployablePost: DeployablePost;
  DeployedPost: DeployedPost;
  DeploymentChange: DeploymentChange;
  FeatureFlags: FeatureFlags;
  FeedItem: FeedItem;
  FieldHospital: FieldHospital;
  HealthStatus: HealthStatus;
  Hospital: Hospital;
  Incident: Incident;
  IncidentDeleted: IncidentDeleted;
  IncidentPost: IncidentPost;
  IncidentTypeDef: IncidentTypeDef;
  IncidentVictim: IncidentVictim;
  LoginSession: LoginSession;
  ManagedUserPublic: ManagedUserPublic;
  MorgueSite: MorgueSite;
  Notice: Notice;
  Ok: Ok;
  OwnProfile: OwnProfile;
  PermissionName: PermissionName;
  QueueItem: QueueItem;
  Reference: Reference;
  Responsible: Responsible;
  RoleDef: RoleDef;
  RoleFeatureSet: RoleFeatureSet;
  RoleFeatures: RoleFeatures;
  Shelter: Shelter;
  SubIncidentCatalog: SubIncidentCatalog;
  TempCode: TempCode;
  TransportMovement: TransportMovement;
  Unit: Unit;
  UpdatedProfile: UpdatedProfile;
  UserDeleted: UserDeleted;
}

export type ContractName = keyof ContractTypes;
