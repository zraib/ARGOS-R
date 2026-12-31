"use client";

import { useMemo } from "react";
import { useArgos } from "@/lib/store";
import type { NavContext } from "@/lib/nav";

/**
 * Ce que la session voit : rôle actif, interrupteurs de module, matrice
 * rôle → fonctionnalités et permissions du rôle. À passer tel quel à `itemVisible`, `visibleGroups`
 * et `areaVisible` (lib/nav.ts).
 */
export function useNavContext(): NavContext {
  const role = useArgos((s) => s.role);
  const flags = useArgos((s) => s.flags);
  const roleFeatures = useArgos((s) => s.roleFeatures);
  const permissions = useArgos((s) => s.permissions);
  const exercise = useArgos((s) => s.exercise !== null);
  return useMemo(() => ({ role, flags, roleFeatures, permissions, exercise }), [role, flags, roleFeatures, permissions, exercise]);
}
