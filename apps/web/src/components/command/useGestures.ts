"use client";

import { useMemo } from "react";
import { commandGestures } from "@/lib/command";
import { hasPermission } from "@/lib/permissions";
import { useArgos } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useMyPermissions } from "@/lib/usePermissions";

/** Les gestes de dispositif et de clôture ouverts à ce compte sur cet incident, à l'instant. */
export function useGestures(incident: Incident) {
  const role = useArgos((s) => s.role);
  const matricule = useArgos((s) => s.sessionUser?.matricule ?? "");
  const permissions = useMyPermissions();
  return useMemo(
    () => commandGestures(incident, { role, matricule, can: (p) => hasPermission(permissions, p) }),
    [incident, role, matricule, permissions],
  );
}
