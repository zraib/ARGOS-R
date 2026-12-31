import { Controller, Get } from "@nestjs/common";
import { SelfService } from "@/common/decorators/self-service.decorator";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { IamService } from "@/modules/iam/iam.service";
import { UsersService, type HeldEntity } from "@/modules/iam/users.service";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";

/** Le compte de la session : son rôle, ses droits, et tout ce qu'il tient. */
export interface MyAccess extends AuthUser {
  /** Les entités du compte, nommées ; celle de la session est dans `scope`. Vide pour qui n'en tient pas. */
  held: HeldEntity[];
  /** Le grade et l'arme, qui se lisent devant le nom. */
  grade?: string;
}

@ApiTags("iam")
@ApiBearerAuth()
@Controller("iam")
export class IamController {
  constructor(
    private readonly iam: IamService,
    private readonly users: UsersService,
  ) {}

  @Get("me")
  @ApiReturns("MyAccess")
  @SelfService()
  @ApiOperation({ summary: "Profil de l'utilisateur courant + permissions résolues" })
  me(@CurrentUser() user: AuthUser): MyAccess {
    return { ...user, held: this.users.heldBy(user.username), grade: this.users.rankOf(user.username) };
  }

  @Get("roles")
  @ApiReturns("RoleDef", { array: true })
  @RequirePermission("users:view")
  @ApiOperation({ summary: "Catalogue des rôles et de leurs permissions" })
  roles() {
    return this.iam.listRoles();
  }

  @Get("permissions")
  @ApiReturns("PermissionName", { array: true })
  @RequirePermission("users:view")
  @ApiOperation({ summary: "Catalogue des permissions" })
  permissions() {
    return this.iam.listPermissions();
  }
}
