import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";
import type { AuthUser } from "@/common/types/auth-user";
import { UsersService } from "@/modules/iam/users.service";

/**
 * Preuve de vie des sessions : chaque requête AUTHENTIFIÉE note l'activité de
 * son compte dans le registre. C'est ce qui permet de dire d'un compte qu'il
 * est en ligne sans le croire sur parole : l'application ouverte interroge
 * l'API en continu, un navigateur fermé se tait — et le compte sort de la
 * présence après `PRESENCE_WINDOW_MS`, sans déconnexion explicite.
 *
 * Les routes publiques (connexion, santé) n'ont pas de compte : rien n'est noté.
 */
@Injectable()
export class PresenceInterceptor implements NestInterceptor {
  constructor(private readonly users: UsersService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (req.user) this.users.noteActivity(req.user.username);
    return next.handle();
  }
}
