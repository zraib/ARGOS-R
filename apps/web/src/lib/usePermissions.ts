"use client";

import { useEffect, useState } from "react";
import { loadMyPermissions } from "@/lib/api";
import { useArgos } from "@/lib/store";
import type { Permissions } from "@/lib/permissions";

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
