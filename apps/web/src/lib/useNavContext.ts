"use client";

import { useMemo } from "react";
import { useArgos } from "@/lib/store";
import type { NavContext } from "@/lib/nav";

/**
 * Ce que la session voit : rôle actif, interrupteurs de module et matrice
 * rôle → fonctionnalités. À passer tel quel à `itemVisible`, `visibleGroups`
 * et `areaVisible` (lib/nav.ts).
 */
export function useNavContext(): NavContext {
  const role = useArgos((s) => s.role);
  const flags = useArgos((s) => s.flags);
  const roleFeatures = useArgos((s) => s.roleFeatures);
  return useMemo(() => ({ role, flags, roleFeatures }), [role, flags, roleFeatures]);
}
