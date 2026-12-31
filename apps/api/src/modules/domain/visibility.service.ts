import { Injectable } from "@nestjs/common";
import { DEPLOYABLE_ROLES, REGIONAL_ROLES, RESPONSIBILITY_KINDS, ROLE_RESPONSIBILITY, isDeployableRole, isFarRole, type Assignments, type ResponsibilityKind } from "@/shared/responsibilities";
import type { Role } from "@/shared/permissions";
import type { Incident } from "@/modules/domain/domain.service";

// ============================================================================
// ARGOS — DOCTRINE DE VISIBILITÉ : qui voit quoi (lot V-1)
//
// Le RBAC dit « ce rôle peut-il lire les incidents ? ». Il ne dit pas
// « LESQUELS ». Jusqu'ici la réponse était « tous », pour tout le monde : un
// wali voyait les opérations de l'autre bout du pays, un compte du PC tactique déployé sur un
// séisme voyait les crues d'une autre région. Ce fichier répond à la question
// manquante, et il est le SEUL à y répondre — un filtrage dispersé dans les
// contrôleurs finirait par diverger d'une route à l'autre.
//
// QUATRE PORTÉES, une par doctrine de commandement :
//
//   global    — admin, superadmin, COIA, état-major général et Ministère de
//               l'Intérieur : le pays entier, c'est leur fonction.
//   region    — place d'armes, wali et PC opérationnel : les incidents de LEUR
//               région administrative. SEULS les incidents suivent la région ;
//               les moyens restent lus au national, pour demander des renforts
//               extérieurs (`MeansViewService` y tait les moyens militaires
//               aux comptes civils).
//   incident  — PC FAR et PC tactique : l'opération pour laquelle le COIA a
//               activé le PC, et elle seule. Un seul incident à la fois ; un PC
//               FAR voit aussi ceux que le COIA lui confie en plus (ADR 0042).
//   entity    — les responsables d'entité : ils servent PLUSIEURS incidents à
//               la fois. Leur périmètre est l'ensemble des incidents où leur
//               entité est engagée, ceux de sa région, et celui où le compte
//               est déployé (abri, parc).
//
// FILTRER N'EST PAS SÉCURISER À SOI SEUL : ce service est appelé côté serveur,
// dans les contrôleurs de lecture. Le frontend n'a rien à filtrer — il reçoit
// déjà ce à quoi il a droit. C'est ce qui évite qu'un oubli d'écran ne devienne
// une fuite.
// ============================================================================

/** Portée effective d'un compte. */
export type VisibilityScope =
  | { kind: "global" }
  | { kind: "region"; region: string }
  | {
      kind: "incident";
      incidentId: string | null;
      /** Un PC FAR : il voit aussi les incidents que le COIA lui a confiés en plus (ADR 0042). */
      leads?: boolean;
    }
  | {
      kind: "entity";
      entities: string[];
      /** Régions des entités : un responsable voit aussi ce qui se déclare dans la région de son établissement. */
      regions: string[];
      /** Opération sur laquelle le compte est déployé (responsable d'abri ou de parc) — visible aussi. */
      incidentId?: string | null;
    };

/** Résout la région d'une entité affectée — fourni par le domaine, que la doctrine ne connaît pas. */
export type RegionOfEntity = (kind: ResponsibilityKind, id: string) => string | undefined;

/** Rôles qui voient tout — leur fonction l'exige. */
const GLOBAL_ROLES: readonly Role[] = ["superadmin", "admin", "coia", "strategic", "interieur"];

/**
 * Rôles de conduite cantonnés à l'incident sur lequel ils sont déployés.
 *
 * La liste n'est pas écrite ici mais DÉRIVÉE de `ROLE_SCOPE_KEY` : c'est la même
 * table qui autorise l'affectation d'un incident (lot V-1) et qui décide du
 * déploiement (V-2). Deux listes parallèles auraient fini par diverger, et un
 * rôle déployable oublié ici aurait vu TOUS les incidents.
 */
const DEPLOYED_ROLES = DEPLOYABLE_ROLES;

/** Les régions (dédoublonnées) de ces entités, si un résolveur est fourni. */
function regionsOf(kind: ResponsibilityKind, ids: readonly string[], regionOf?: RegionOfEntity): string[] {
  if (!regionOf) return [];
  return [...new Set(ids.map((id) => regionOf(kind, id)).filter((r): r is string => !!r))];
}

/** Rôles dont le périmètre est l'ensemble des incidents où leur entité sert. */
const ENTITY_ROLES = Object.keys(ROLE_RESPONSIBILITY) as Role[];

@Injectable()
export class VisibilityService {
  /**
   * Portée d'un compte, depuis son rôle et ses affectations.
   *
   * DEFAULT-DENY : un rôle cantonné SANS affectation ne voit rien. Un wali
   * sans région, un compte du PC tactique non déployé : liste vide. Le silence d'une
   * affectation ne vaut pas permission — c'est ce qui rend l'oubli
   * administratif visible plutôt que dangereux.
   */
  scopeOf(role: Role, assignments: Assignments | undefined, regionOf?: RegionOfEntity): VisibilityScope {
    if (GLOBAL_ROLES.includes(role)) return { kind: "global" };

    // Un responsable : SES entités, leur région, et l'opération où il est
    // déployé s'il l'est (abri, parc) — avant la règle générale des postes
    // déployables, qui l'aveuglerait sur le reste tant qu'il ne l'est pas.
    if (ENTITY_ROLES.includes(role)) {
      const second = assignments?.second;
      const parKind = [
        ...RESPONSIBILITY_KINDS.flatMap((kind) => (assignments?.[kind] ? [[kind, assignments[kind]] as const] : [])),
        ...(second ? [[ROLE_RESPONSIBILITY[second.role]!, second.id] as const] : []),
      ];
      return {
        kind: "entity",
        entities: [...new Set(parKind.map(([, id]) => id))],
        regions: [...new Set(parKind.flatMap(([kind, id]) => regionsOf(kind, [id], regionOf)))],
        ...(isDeployableRole(role) ? { incidentId: assignments?.incident ?? null } : {}),
      };
    }

    // Place d'armes, wali et PC opérationnel : LEUR région, rien d'autre.
    if (REGIONAL_ROLES.includes(role)) {
      return { kind: "region", region: assignments?.region ?? "" };
    }

    if (DEPLOYED_ROLES.includes(role)) {
      return { kind: "incident", incidentId: assignments?.incident ?? null, ...(isFarRole(role) ? { leads: true } : {}) };
    }

    // Rôle inconnu de la doctrine : rien. Ajouter un rôle sans le classer ici
    // le prive d'accès plutôt que de lui en ouvrir un par inadvertance.
    return { kind: "entity", entities: [], regions: [] };
  }

  /** Portée d'un compte, depuis son rôle et ses affectations (même chemin pour tous les contrôleurs). */
  scopeOfUser(role: Role, assignments: Assignments | undefined, regionOf?: RegionOfEntity): VisibilityScope {
    return this.scopeOf(role, assignments, regionOf);
  }

  /**
   * Incidents visibles.
   *
   * `entitiesOnIncident` fournit, pour un incident, les entités qui y servent —
   * intervenants déclarés ET destinataires de boucles ouvertes. Le service ne
   * connaît pas les missions : il reçoit cette réponse, ce qui évite au domaine
   * de dépendre du module missions.
   */
  filterIncidents(
    incidents: Incident[],
    scope: VisibilityScope,
    entitiesOnIncident: (incidentId: string) => string[],
  ): Incident[] {
    switch (scope.kind) {
      case "global":
        return incidents;
      case "region":
        return scope.region ? incidents.filter((i) => i.region === scope.region) : [];
      case "incident":
        return scope.incidentId
          ? incidents.filter((i) => i.id === scope.incidentId || (scope.leads && i.command?.far?.leadId === scope.incidentId && !i.command.far.ended))
          : [];
      case "entity": {
        // Ce qui le concerne : les opérations où son entité sert, celles de
        // la région de son entité, et celle où il est déployé. Rien de tout
        // cela → rien (default-deny).
        if (scope.entities.length === 0 && scope.regions.length === 0 && !scope.incidentId) return [];
        return incidents.filter((i) => {
          if (scope.incidentId && i.id === scope.incidentId) return true;
          if (scope.regions.includes(i.region)) return true;
          if (scope.entities.length === 0) return false;
          const serving = entitiesOnIncident(i.id);
          return scope.entities.some((e) => serving.includes(e));
        });
      }
    }
  }

  /**
   * Un incident précis est-il visible ? Sert à garder le dashboard d'incident
   * (lot V-3) : un compte du PC tactique ne doit pas pouvoir ouvrir celui d'une autre opération
   * en devinant son identifiant.
   */
  canSeeIncident(
    incident: Incident,
    scope: VisibilityScope,
    entitiesOnIncident: (incidentId: string) => string[],
  ): boolean {
    return this.filterIncidents([incident], scope, entitiesOnIncident).length > 0;
  }
}
