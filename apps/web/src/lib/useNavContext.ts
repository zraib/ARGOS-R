"use client";

import { useCallback, useMemo } from "react";
import { useArgos } from "@/lib/store";
import { opensHref, type NavContext } from "@/lib/nav";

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

/** Pour un bouton ou une alerte qui mène à un écran : `opens(HREF.map)` dit s'il s'ouvre à ce compte. */
export function useOpens(): (href: string) => boolean {
  const ctx = useNavContext();
  return useCallback((href: string) => opensHref(href, ctx), [ctx]);
}
