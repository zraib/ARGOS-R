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
  IncidentPost,
  MorgueSite,
  QueueItem,
  Shelter,
  TransportMovement,
  Unit,
} from "@/modules/domain/domain.types";

export interface ContractTypes {
  FeedItem: FeedItem;
  FieldHospital: FieldHospital;
  Hospital: Hospital;
  Incident: Incident;
  IncidentPost: IncidentPost;
  MorgueSite: MorgueSite;
  QueueItem: QueueItem;
  Shelter: Shelter;
  TransportMovement: TransportMovement;
  Unit: Unit;
}

export type ContractName = keyof ContractTypes;
