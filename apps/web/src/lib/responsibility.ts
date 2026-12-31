"use client";

// ============================================================================
// ARGOS — responsabilité de la session
//
// Résout « de quoi ce compte est-il responsable, et sur quelle entité ? » à
// partir du rôle actif et des affectations servies par l'API à la connexion.
//
// RAPPEL DE SÉCURITÉ : ce module ne protège rien. Il oriente l'interface. Le
// cantonnement réel est appliqué par l'API (ScopeGuard) — un utilisateur qui
// contournerait l'écran se heurterait à un 403.
// ============================================================================

import { useCallback } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { navLabel, type NavKey } from "@/lib/nav";
import { RESPONSIBILITY_OF_ROLE, type ResponsibilityKind, type Role } from "@/lib/roles";
import type { Hospital, MyEntity } from "@/lib/types";
import type { ModulesDict } from "@/lib/i18n/modules";
import { tpl } from "@/lib/i18n/format";

const NONE: MyEntity[] = [];

/** Responsabilité résolue de la session courante. */
export interface SessionResponsibility {
  /** Nature d'entité pilotée, ou `null` si le rôle actif n'est pas un responsable. */
  kind: ResponsibilityKind | null;
  /** Identifiant de l'entité affectée, ou `null` si aucune. */
  entityId: string | null;
}

/** Responsabilité du rôle ACTIF (un compte multi-rôles en change en session). */
export function useResponsibility(): SessionResponsibility {
  const role = useArgos((s) => s.role);
  const sessionUser = useArgos((s) => s.sessionUser);
  const kind = RESPONSIBILITY_OF_ROLE[role] ?? null;
  return { kind, entityId: kind ? (sessionUser?.assignments?.[kind] ?? null) : null };
}

/** « Mon hôpital », « Ma morgue mobile »… : ce que tient un rôle de responsable. */
export function posteLabel(nav: ModulesDict["poste"]["nav"], role: Role): string {
  const kind = RESPONSIBILITY_OF_ROLE[role];
  if (!kind) return "";
  return role === "resp_mobile_morgue" ? nav.mobile_morgue : nav[kind];
}

export interface MyEntities {
  /** Tout ce que le compte tient. */
  held: MyEntity[];
  /** Celle qu'il tient en ce moment ; `null` quand le rôle actif n'est pas un responsable. */
  active: MyEntity | null;
  /** Passe à une autre entité du compte, sans se déconnecter. Un échec est dit à l'écran. */
  pass: (to: MyEntity) => Promise<boolean>;
}

/** Les entités du compte connecté : il les tient toutes, une seule à la fois (ADR 0058). */
export function useMyEntities(): MyEntities {
  const m = useModules();
  const { entityId } = useResponsibility();
  const role = useArgos((s) => s.role);
  const held = useArgos((s) => s.sessionUser?.held) ?? NONE;
  const switchRole = useArgos((s) => s.switchRole);
  const showToast = useArgos((s) => s.showToast);
  const active = held.find((h) => h.role === role && h.id === entityId) ?? null;
  const pass = useCallback(
    async (to: MyEntity) => {
      const ok = await switchRole(to.role, to.id);
      showToast(ok ? tpl(m.poste.sw_done, { name: to.name }) : m.poste.sw_failed);
      return ok;
    },
    [switchRole, showToast, m],
  );
  return { held, active, pass };
}

/**
 * Le nom des écrans dans le menu. Le poste d'un responsable s'appelle comme ce
 * qu'il tient : « Mon hôpital », « Ma morgue mobile »…
 */
export function useNavLabel(): (key: NavKey) => string {
  const t = useDict();
  const nav = useModules().poste.nav;
  const role = useArgos((s) => s.role);
  return useCallback(
    (key: NavKey) => {
      return key === "myresp" && isResponsibleRole(role) ? posteLabel(nav, role) : navLabel(key, t);
    },
    [t, nav, role],
  );
}

/** L'hôpital dont la session a la responsabilité, ou `null`. */
export function useMyHospital(): Hospital | null {
  const { kind, entityId } = useResponsibility();
  const hospitals = useArgos((s) => s.hospitals);
  if (kind !== "hospital" || !entityId) return null;
  return hospitals.find((h) => h.id === entityId) ?? null;
}

/** Le rôle est-il rattaché à une entité (et donc concerné par « Ma responsabilité ») ? */
export function isResponsibleRole(role: Role): boolean {
  return RESPONSIBILITY_OF_ROLE[role] !== undefined;
}

