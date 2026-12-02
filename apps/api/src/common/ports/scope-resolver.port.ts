// ============================================================================
// ARGOS — port de résolution de portée ABAC
//
// La garde JWT a besoin de connaître les entités affectées à un compte et de
// savoir s'il est suspendu, mais elle n'a pas à connaître le registre des
// utilisateurs : `common/` ne doit
// pas dépendre de `modules/`. On inverse donc la dépendance — la garde déclare
// le service dont elle a besoin, le module IAM le fournit.
// ============================================================================

import type { Assignments } from "@/shared/responsibilities";

/**
 * Ce que la garde relit du registre des comptes à chaque requête, par nom
 * d'utilisateur : les entités affectées, et la suspension du compte.
 */
export interface ScopeResolver {
  resolveScope(username: string): Assignments | undefined;
  /** Le compte est-il suspendu ? Un compte absent du registre ne l'est pas. */
  isSuspended(username: string): boolean;
}

export const SCOPE_RESOLVER = Symbol("SCOPE_RESOLVER");
