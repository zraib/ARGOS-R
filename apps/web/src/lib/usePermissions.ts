"use client";

import { useEffect, useState } from "react";
import { loadMyPermissions } from "@/lib/api";
import { useArgos } from "@/lib/store";
import { hasPermission, type Permissions } from "@/lib/permissions";

/**
 * Permissions du compte connecté (`/iam/me`), relues à chaque changement de
 * rôle actif. La lecture est partagée par jeton avec le chargement du domaine :
 * plusieurs écrans montés ensemble ne la refont pas.
 */
export function useMyPermissions(): Permissions {
  const role = useArgos((s) => s.role);
  const [perms, setPerms] = useState<Permissions>(null);
  useEffect(() => {
    let vivant = true;
    void loadMyPermissions().then((p) => {
      if (vivant) setPerms(p);
    });
    return () => {
      vivant = false;
    };
  }, [role]);
  return perms;
}

/**
 * Le compte peut-il faire ce geste (`"incidents:create"`) ? C'est la réponse du
 * serveur (`/iam/me`), pas une liste de rôles recopiée : un droit changé dans la
 * matrice change l'écran du même coup. Tant qu'elle est inconnue, non.
 */
export function useCan(name: string): boolean {
  return useArgos((s) => hasPermission(s.permissions, name));
}
