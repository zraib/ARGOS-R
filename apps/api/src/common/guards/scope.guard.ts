import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { REQUIRE_SCOPE_KEY, type ScopeRequirement } from "@/common/decorators/require-scope.decorator";
import { responsibilityOfRole } from "@/shared/responsibilities";
import type { AuthUser } from "@/common/types/auth-user";

/** Un compte qui tient deux entités n'agit que sur celle où il est passé (ADR 0058). */
const ELSEWHERE = "Cette entité est à vous, mais ce n'est pas celle que vous tenez en ce moment : passez à elle dans votre espace.";

/**
 * Garde ABAC : cantonne un responsable à l'entité qui lui est AFFECTÉE.
 *
 * Troisième maillon de la chaîne, après l'authentification (JwtAuthGuard) et
 * l'autorisation par rôle (PermissionsGuard). Le RBAC dit « ce rôle peut
 * modifier un hôpital » ; cette garde dit « mais seulement CELUI-CI ».
 *
 * Elle ne s'applique qu'aux rôles rattachés à la nature d'entité visée. Un
 * administrateur ou un chef de PC tactique n'est responsable d'aucun établissement
 * en particulier : son accès reste gouverné par le seul RBAC. Un responsable
 * d'une autre nature, lui, est refusé.
 *
 * Un responsable SANS entité affectée est refusé (default-deny) : un compte mal
 * configuré ne doit jamais valoir passe-partout.
 */
@Injectable()
export class ScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<ScopeRequirement | undefined>(REQUIRE_SCOPE_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required) return true; // route non cantonnée

    const req = ctx.switchToHttp().getRequest<{ user?: AuthUser; params?: Record<string, string> }>();
    const user = req.user;
    if (!user) throw new ForbiddenException("Non authentifié");

    // Ce rôle ne répond d'aucune entité (commandement, cellules) : le
    // cantonnement ne le concerne pas, le RBAC a déjà tranché.
    const kind = responsibilityOfRole(user.role);
    if (!kind) return true;
    // Responsable d'une AUTRE nature : le droit du module lui sert à tenir la
    // sienne, pas celle-ci — celui d'un hôpital de campagne détient
    // `hospinet:update` sans pouvoir écrire sur un hôpital.
    const target = req.params?.[required.param];
    if (kind !== required.kind) {
      if (target && user.scope?.[required.kind] === target) throw new ForbiddenException(ELSEWHERE);
      throw new ForbiddenException("Hors périmètre : cette entité n'est pas de celles dont vous avez la responsabilité.");
    }

    const owned = user.scope?.[required.kind];
    if (!owned) {
      throw new ForbiddenException(
        `Aucune entité de type « ${required.kind} » n'est affectée à ce compte : contactez l'administrateur.`,
      );
    }

    if (!target) throw new ForbiddenException("Entité cible absente de la requête");
    if (target !== owned) {
      throw new ForbiddenException(
        user.scope?.second?.id === target ? ELSEWHERE : "Hors périmètre : cette entité n'est pas celle dont vous avez la responsabilité.",
      );
    }
    return true;
  }
}
