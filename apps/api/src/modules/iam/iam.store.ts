import type { Role } from "@/shared/permissions";
import type { ManagedUser } from "@/modules/iam/users.service";

// ============================================================================
// Où vit le registre des comptes — le port, et ce qu'il garde.
//
// `UsersService` reste la seule autorité sur les comptes (règles, hachage,
// portées) et garde le registre en mémoire pour répondre sans attendre : la
// garde JWT lit la portée d'un compte à chaque requête. Le port ne fait que
// RELIRE le registre au démarrage et l'ÉCRIRE après chaque changement.
//
//   - sans magasin (DB_DRIVER=memory) : instantané JSON `iam.json`, comme avant ;
//   - `DrizzleIamStore` (DB_DRIVER=postgres) : tables `iam_accounts` et
//     `iam_settings`, une ligne par compte.
// ============================================================================

/** Ce que le registre garde d'une exécution à l'autre. */
export interface IamSnapshot {
  users: ManagedUser[];
  roleFeatures?: Record<Role, Record<string, boolean>>;
  /** Ouvertures de modules déjà appliquées à la matrice (`FEATURE_GRANTS`). */
  featureGrants?: string[];
}

export interface IamStore {
  /** Le registre enregistré, ou `null` si le magasin est vide (station neuve, ou pas encore migrée). */
  load(): Promise<IamSnapshot | null>;
  /** Remplace le registre enregistré par celui-ci, d'un bloc : tout ou rien. */
  save(snapshot: IamSnapshot): Promise<void>;
}

/** Jeton d'injection du magasin (absent en DB_DRIVER=memory). */
export const IAM_STORE = "IAM_STORE";
