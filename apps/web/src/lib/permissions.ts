// ============================================================================
// ARGOS — permissions effectives du compte connecté, pour masquer un geste
//
// L'API reste l'autorité (RBAC default-deny) : l'écran ne fait que cacher un
// bouton qu'elle refuserait. Les permissions viennent de `/iam/me`, résolues
// côté serveur depuis le rôle actif ; `"*"` est le joker du Super Administrateur.
// Le crochet React qui les lit est dans `lib/usePermissions.ts`.
// ============================================================================

/** Permissions telles que `/iam/me` les renvoie : liste, joker, ou inconnues (`null`). */
export type Permissions = readonly string[] | "*" | null;

/** Le compte détient-il `name` ? Inconnues → non : on ne montre pas un geste au hasard. */
export function hasPermission(perms: Permissions, name: string): boolean {
  if (perms === "*") return true;
  return !!perms && perms.includes(name);
}
