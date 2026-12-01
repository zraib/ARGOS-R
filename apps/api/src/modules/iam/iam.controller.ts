import { Controller, Get } from "@nestjs/common";
import { SelfService } from "@/common/decorators/self-service.decorator";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { IamService } from "@/modules/iam/iam.service";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import type { AuthUser } from "@/common/types/auth-user";

@ApiTags("iam")
@ApiBearerAuth()
@Controller("iam")
export class IamController {
  constructor(private readonly iam: IamService) {}

  @Get("me")
  @ApiReturns("AuthUser")
  @SelfService()
  @ApiOperation({ summary: "Profil de l'utilisateur courant + permissions résolues" })
  me(@CurrentUser() user: AuthUser) {
    return user;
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
