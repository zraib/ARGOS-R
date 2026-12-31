"use client";

import { useMemo } from "react";
import { assignableSides, maintainsSide, type Side } from "@/lib/sides";
import { useArgos } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";

/**
 * Les côtés dont ce compte ouvre et tient les fiches : le sien, les deux pour
 * l'Administration. Une fenêtre d'ajout ne propose que ceux-là : un site de
 * l'autre côté serait refusé, ou créé par quelqu'un qui ne le tiendrait pas.
 */
export function useHeldSides(): readonly Side[] {
  const role = useArgos((s) => s.role);
  const own = useAccountSide();
  return useMemo(() => {
    const sides = assignableSides(role);
    return sides.length > 1 ? sides : [own];
  }, [role, own]);
}

/** Ce compte tient-il les fiches de ce côté ? Son droit de modifier vient en plus. */
export function useMaintainsSide(side: Side): boolean {
  return maintainsSide(useArgos((s) => s.role), side);
}
