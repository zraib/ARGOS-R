"use client";

// ============================================================================
// IRIS — ce que le compte peut faire d'une fiche d'établissement ou de site
//
// D'après la matrice (`hospinet:update`, `morgue:update`) et la responsabilité
// de la session : un responsable d'établissement ne modifie que le sien, un
// responsable de site mortuaire que le sien. La lecture suit la même règle
// pour la liste nominative et le parc : le serveur (RequireScope sur
// `/:holderId/members|vehicles`) ne les ouvre à un responsable que pour son
// entité. L'écran ne fait que cacher un geste ou un onglet que le serveur
// refuserait ; il reste l'autorité.
// ============================================================================

import { useArgos } from "@/lib/store";
import { hasPermission, mayRead } from "@/lib/permissions";
import { useResponsibility } from "@/lib/responsibility";

type SoinsKind = "hospital" | "field_hospital" | "morgue";
const UPDATE: Record<SoinsKind, string> = { hospital: "hospinet:update", field_hospital: "hospinet:update", morgue: "morgue:update" };
const VIEW: Record<SoinsKind, string> = { hospital: "hospinet:view", field_hospital: "hospinet:view", morgue: "morgue:view" };

export function useCanEditEntity(kind: SoinsKind, id: string | null | undefined): boolean {
  const permissions = useArgos((s) => s.permissions);
  const mine = useResponsibility();
  if (!id || !hasPermission(permissions, UPDATE[kind])) return false;
  // Un responsable ne tient que SON entité : ni une autre du même type, ni une d'une autre nature.
  if (mine.kind) return mine.kind === kind && mine.entityId === id;
  return true;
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
