"use client";

// ============================================================================
// IRIS — quelles unités ce compte affecte à un incident
//
// La règle est dans `lib/sides.ts` (miroir du serveur, qui tranche) ; ce crochet
// lui donne le compte de la session. Tous les écrans qui proposent d'affecter
// une unité passent par ici : une unité proposée est une unité acceptée.
// ============================================================================

import { useMemo } from "react";
import { assignableSides, mayAssignUnit, type Side } from "@/lib/sides";
import { useArgos } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";

export interface AssignerView {
  /** Le compte affecte des unités, de l'un des deux côtés au moins. */
  holds: boolean;
  /** Les côtés dont il affecte les unités : aucun s'il n'en affecte pas. */
  sides: readonly Side[];
  /** Affecte-t-il CELLE-CI ? */
  assigns: (unit: { corps?: string; region?: string }) => boolean;
}

const NONE: readonly Side[] = [];

export function useAssigner(): AssignerView {
  const role = useArgos((s) => s.role);
  const region = useArgos((s) => (s.sessionUser?.assignments as { region?: string } | undefined)?.region);
  const holds = useCan("unit_assignments:create");
  return useMemo(
    () => ({ holds, sides: holds ? assignableSides(role) : NONE, assigns: (unit) => mayAssignUnit({ role, holds, region }, unit) }),
    [role, holds, region],
  );
}
