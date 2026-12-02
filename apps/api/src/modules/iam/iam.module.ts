import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { DRIZZLE } from "@/db/database.module";
import type { Db } from "@/db/client";
import type { DbDriver } from "@/config/configuration";
import { IAM_STORE, type IamStore } from "@/modules/iam/iam.store";
import { DrizzleIamStore } from "@/modules/iam/iam.drizzle.store";
import { IamService } from "@/modules/iam/iam.service";
import { UsersService } from "@/modules/iam/users.service";
import { IamController } from "@/modules/iam/iam.controller";
import { UsersController } from "@/modules/iam/users.controller";
import { AuthController } from "@/modules/iam/auth.controller";
import { PresenceInterceptor } from "@/modules/iam/presence.interceptor";
import { SCOPE_RESOLVER } from "@/common/ports/scope-resolver.port";

@Module({
  controllers: [AuthController, IamController, UsersController],
  providers: [
    IamService,
    // Registre des comptes en PostgreSQL quand la base est là ; sinon `null`
    // et UsersService garde l'instantané JSON (développement, tests).
    {
      provide: IAM_STORE,
      inject: [ConfigService, DRIZZLE],
      useFactory: (config: ConfigService, db: Db | null): IamStore | null =>
        config.get<DbDriver>("dbDriver") === "postgres" && db ? new DrizzleIamStore(db) : null,
    },
    UsersService,
    // Le registre des comptes fournit la portée ABAC à la garde JWT, qui ne
    // connaît que le port `ScopeResolver` (common/ ne dépend pas de modules/).
    { provide: SCOPE_RESOLVER, useExisting: UsersService },
    // Chaque requête authentifiée entretient la présence de son compte.
    { provide: APP_INTERCEPTOR, useClass: PresenceInterceptor },
  ],
  exports: [IamService, UsersService, SCOPE_RESOLVER],
})
export class IamModule {}
