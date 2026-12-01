import type { PermissionName, Role } from "@/shared/permissions";
import type { Assignments } from "@/shared/responsibilities";

/** Identité authentifiée résolue depuis le jeton (claims Keycloak ou dev). */
export interface AuthUser {
  /** Sujet du jeton. */
  sub: string;
  /** Identifiant de connexion (matricule). */
  username: string;
  /** Rôle actif porté par le jeton. */
  role: Role;
  /** Permissions effectives, résolues côté serveur depuis le rôle (RBAC). */
  permissions: PermissionName[] | "*";
  /**
   * Portée ABAC : entité affectée par nature de responsabilité
   * (ex. `{ hospital: "H4" }`). Résolue côté serveur depuis le registre des
   * comptes à CHAQUE requête — jamais lue dans le jeton, pour qu'une
   * réaffectation prenne effet immédiatement et qu'aucune portée ne puisse
   * être revendiquée par le client. Absente pour les rôles non rattachés
   * (superadmin, admin, TACOM, cellules).
   */
  scope?: Assignments;
}
