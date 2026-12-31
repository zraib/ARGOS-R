"use client";

// ============================================================================
// IRIS — ce que le compte peut faire d'une fiche d'établissement ou de site
//
// D'après la matrice (`hospinet:update`, `morgue:update`), la responsabilité de
// la session — un responsable ne modifie que son entité — et le côté : le PC
// FAR tient les fiches militaires, le PC opérationnel les civiles (ADR 0044).
// La lecture suit la même règle
// pour la liste nominative et le parc : le serveur (RequireScope sur
// `/:holderId/members|vehicles`) ne les ouvre à un responsable que pour son
// entité. L'écran ne fait que cacher un geste ou un onglet que le serveur
// refuserait ; il reste l'autorité.
// ============================================================================

import { useArgos } from "@/lib/store";
import { hasPermission, mayRead } from "@/lib/permissions";
import { useResponsibility } from "@/lib/responsibility";
import { maintainsSide, sideOfHospital, sideOfMorgue, type Side } from "@/lib/sides";
import type { MorgueSite } from "@/lib/types";

type SoinsKind = "hospital" | "field_hospital" | "morgue";
const UPDATE: Record<SoinsKind, string> = { hospital: "hospinet:update", field_hospital: "hospinet:update", morgue: "morgue:update" };
const VIEW: Record<SoinsKind, string> = { hospital: "hospinet:view", field_hospital: "hospinet:view", morgue: "morgue:view" };

/** Le côté d'une fiche, lu dans le registre qui la porte ; inconnue, elle est tenue pour militaire. */
function useSideOf(kind: SoinsKind, id: string | null | undefined): Side {
  return useArgos((s): Side => {
    if (kind === "morgue") {
      const site = s.morgues.find((x) => x.id === id);
      return site ? sideOfMorgue(site, s.hospitals) : "military";
    }
    const h = (kind === "hospital" ? s.hospitals : s.fieldHosps).find((x) => x.id === id);
    return h ? sideOfHospital(h) : "military";
  });
}

export function useCanEditEntity(kind: SoinsKind, id: string | null | undefined): boolean {
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const side = useSideOf(kind, id);
  const mine = useResponsibility();
  if (!id || !hasPermission(permissions, UPDATE[kind])) return false;
  // Un responsable ne tient que SON entité : ni une autre du même type, ni une d'une autre nature.
  if (mine.kind) return mine.kind === kind && mine.entityId === id;
  return maintainsSide(role, side);
}

/**
 * Replier cette morgue mobile : ceux qui les déploient, pour leur côté ; un
 * directeur d'hôpital pour la sienne ; son propre responsable.
 */
export function useCanRecallMorgue(site: MorgueSite): boolean {
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const side = useSideOf("morgue", site.id);
  const mine = useResponsibility();
  const deploys = hasPermission(permissions, "morgue_deployment:create");
  if (site.kind !== "mobile") return false;
  if (mine.kind === "morgue") return mine.entityId === site.id;
  if (mine.kind === "hospital") return deploys && !!site.hospitalId && mine.entityId === site.hospitalId;
  return !mine.kind && deploys && maintainsSide(role, side);
}

/**
 * Le compte peut-il lire la liste nominative et le parc de cette entité ?
 * Faux pour un responsable devant l'entité d'un autre : on n'ouvre alors ni
 * les onglets ni la requête (qui finirait en 403).
 */
export function useCanReadRoster(kind: SoinsKind, id: string | null | undefined): boolean {
  const permissions = useArgos((s) => s.permissions);
  const mine = useResponsibility();
  if (!id || !mayRead(permissions, VIEW[kind])) return false;
  // Un responsable ne tient que SON entité : ni une autre du même type, ni une d'une autre nature.
  if (mine.kind) return mine.kind === kind && mine.entityId === id;
  return true;
}
