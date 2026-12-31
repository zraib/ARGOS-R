import { CanActivate, ExecutionContext, Inject, Injectable, Optional, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { IS_PUBLIC_KEY } from "@/common/decorators/public.decorator";
import { SCOPE_RESOLVER, type ScopeResolver } from "@/common/ports/scope-resolver.port";
import type { AppConfig } from "@/config/configuration";
import { ROLES, isRole, permissionsForRole, type Role } from "@/shared/permissions";
import type { AuthUser } from "@/common/types/auth-user";

// Ordre de priorité si le jeton porte plusieurs rôles (Keycloak realm_access).
const ROLE_PRIORITY = [...ROLES];

interface KeycloakClaims extends JWTPayload {
  preferred_username?: string;
  realm_access?: { roles?: string[] };
  role?: string;
  /** L'entité que la session tient en ce moment, pour un compte qui en tient deux. */
  entity?: string;
}

/**
 * Garde d'authentification globale. Vérifie le jeton porteur :
 *  - mode `keycloak` : RS256 via le JWKS distant, issuer + audience contrôlés ;
 *  - mode `dev` : HS256 avec un secret local (tests sans serveur Keycloak).
 * Le rôle est lu depuis le jeton mais les PERMISSIONS sont résolues côté serveur
 * (RBAC) — jamais fait confiance à des permissions portées par le client.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  private jwks?: JWTVerifyGetKey;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<AppConfig, true>,
    // Optionnel : la garde reste fonctionnelle si aucun résolveur n'est fourni
    // (la portée est alors absente, donc le ScopeGuard refuse — default-deny).
    @Optional() @Inject(SCOPE_RESOLVER) private readonly scopes?: ScopeResolver,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string>; user?: AuthUser }>();
    const auth = req.headers["authorization"] ?? req.headers["Authorization"];
    if (!auth || !auth.startsWith("Bearer ")) throw new UnauthorizedException("Jeton porteur manquant");
    const token = auth.slice(7).trim();

    const claims = await this.verify(token);
    const role = this.resolveRole(claims);
    if (!role) throw new UnauthorizedException("Aucun rôle IRIS dans le jeton");

    const username = claims.preferred_username ?? String(claims.sub ?? "inconnu");
    // Un compte suspendu perd l'accès dès la requête suivante : son jeton, encore
    // valide, ne suffit plus.
    if (this.scopes?.isSuspended(username)) throw new UnauthorizedException("Compte suspendu");
    req.user = {
      sub: String(claims.sub ?? ""),
      username,
      role,
      permissions: permissionsForRole(role),
      // Portée ABAC relue à chaque requête depuis le registre des comptes : une
      // réaffectation prend effet immédiatement et le client ne peut
      // revendiquer aucun périmètre. Le jeton dit seulement LAQUELLE de ses
      // entités le compte a choisie ; le registre dit si elle est à lui.
      scope: this.scopes?.resolveScope(username, { role, entity: typeof claims.entity === "string" ? claims.entity : undefined }),
    };
    return true;
  }

  private async verify(token: string): Promise<KeycloakClaims> {
    const mode = this.config.get("authMode", { infer: true });
    try {
      if (mode === "dev") {
        const secret = new TextEncoder().encode(this.config.get("devSecret", { infer: true }));
        const { payload } = await jwtVerify(token, secret);
        return payload as KeycloakClaims;
      }
      const kc = this.config.get("keycloak", { infer: true });
      if (!this.jwks) this.jwks = createRemoteJWKSet(new URL(kc.jwksUri));
      const { payload } = await jwtVerify(token, this.jwks, { issuer: kc.issuer, audience: kc.audience });
      return payload as KeycloakClaims;
    } catch {
      throw new UnauthorizedException("Jeton invalide ou expiré");
    }
  }

  private resolveRole(claims: KeycloakClaims): Role | null {
    // Jeton dev : rôle porté directement.
    if (isRole(claims.role)) return claims.role;
    // Keycloak : on retient le rôle ARGOS de plus haute priorité présent.
    const roles = claims.realm_access?.roles ?? [];
    for (const r of ROLE_PRIORITY) if (roles.includes(r)) return r;
    return null;
  }
}
