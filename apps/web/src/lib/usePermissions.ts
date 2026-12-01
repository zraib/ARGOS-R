"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useArgos } from "@/lib/store";
import type { Permissions } from "@/lib/permissions";

/** Permissions du compte connecté (`/iam/me`), relues à chaque changement de rôle actif. */
export function useMyPermissions(): Permissions {
  const role = useArgos((s) => s.role);
  const [perms, setPerms] = useState<Permissions>(null);
  useEffect(() => {
    let vivant = true;
    void api
      .me()
      .then((r) => {
        if (vivant) setPerms(r.data?.permissions ?? null);
      })
      .catch(() => {
        if (vivant) setPerms(null);
      });
    return () => {
      vivant = false;
    };
  }, [role]);
  return perms;
}
