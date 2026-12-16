"use client";

// ============================================================================
// IRIS — ouvre la liste nominative et le parc d'une entité tant qu'il est monté
//
// Le magasin ne tient qu'UNE entité ouverte à la fois (`rosterHolder`). Une
// fiche qui n'est pas un composant (la fiche d'un établissement est une
// fonction de rendu de la page) monte ce composant pour ouvrir la sienne ; le
// démontage la referme.
// ============================================================================

import { useHolderRoster } from "@/components/roster/RosterPanels";
import type { HolderKind } from "@/lib/roster";

export function HolderRosterScope({ kind, id }: { kind: HolderKind; id: string }) {
  useHolderRoster(kind, id);
  return null;
}
