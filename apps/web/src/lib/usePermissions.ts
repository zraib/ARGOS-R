"use client";

import { useArgos } from "@/lib/store";
import { hasPermission, type Permissions } from "@/lib/permissions";

/** Permissions du rôle actif (`/iam/me`), tenues par la session ; `null` tant qu'elles sont inconnues. */
export function useMyPermissions(): Permissions {
  return useArgos((s) => s.permissions);
}

/**
 * Le compte peut-il faire ce geste (`"incidents:create"`) ? C'est la réponse du
 * serveur (`/iam/me`), pas une liste de rôles recopiée : un droit changé dans la
 * matrice change l'écran du même coup. Tant qu'elle est inconnue, non.
 */
export function useCan(name: string): boolean {
  return useArgos((s) => hasPermission(s.permissions, name));
}
