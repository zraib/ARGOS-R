"use client";

// ============================================================================
// IRIS — de quel côté est le compte qui regarde l'écran
//
// Un collaborateur l'est par son rôle ; un responsable, par l'entité qu'il
// tient : le directeur d'un hôpital civil est un civil. Sans entité connue, il
// est tenu pour civil, comme au serveur (`MeansViewService.isCivil`).
// ============================================================================

import { useResponsibility } from "@/lib/responsibility";
import { sideOfHospital, sideOfMorgue, sideOfRole, sideOfShelter, sideOfUnit, type Side } from "@/lib/sides";
import { useArgos } from "@/lib/store";

export function useAccountSide(): Side {
  const role = useArgos((s) => s.role);
  const { kind, entityId } = useResponsibility();
  const side = useArgos((s): Side | null => {
    if (!kind) return null;
    if (kind === "unit" || kind === "equipment") {
      const u = s.units.find((x) => x.id === entityId);
      return u ? sideOfUnit(u) : "civil";
    }
    if (kind === "hospital" || kind === "field_hospital") {
      const h = (kind === "hospital" ? s.hospitals : s.fieldHosps).find((x) => x.id === entityId);
      return h ? sideOfHospital(h) : "civil";
    }
    if (kind === "shelter") {
      const a = s.shelters.find((x) => x.id === entityId);
      return a ? sideOfShelter(a) : "civil";
    }
    const m = s.morgues.find((x) => x.id === entityId);
    return m ? sideOfMorgue(m, s.hospitals) : "civil";
  });
  return side ?? sideOfRole(role);
}
