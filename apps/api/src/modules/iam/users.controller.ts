import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { UsersService } from "@/modules/iam/users.service";
import { CreateUserDto, SetActiveDto, ToggleRoleFeatureDto, UpdateUserDto } from "@/modules/iam/dto";
import { CurrentUser } from "@/common/decorators/current-user.decorator";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { SelfService } from "@/common/decorators/self-service.decorator";
import type { AuthUser } from "@/common/types/auth-user";
import { isRole, type Role } from "@/shared/permissions";

/**
 * Gestion des utilisateurs (Phase 2). Les routes sont protégées par le RBAC
 * (default-deny), hormis la LECTURE de la matrice rôle → fonctionnalités,
 * servie à tout compte connecté ; les règles d'attribution de rôles et de
 * gestion des comptes privilégiés sont appliquées côté serveur (frontière de
 * sécurité).
 * Les mutations sont automatiquement journalisées (audit chaîné).
 */
@ApiTags("iam")
@ApiBearerAuth()
@Controller("iam")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get("users")
  @ApiReturns("ManagedUserPublic", { array: true })
  @RequirePermission("users:view")
  @ApiOperation({ summary: "Lister les utilisateurs (Admin/Super Admin)" })
  list(@CurrentUser() actor: AuthUser) {
    // Filtrage côté serveur : un Administrateur ne voit aucun Super Admin.
    return this.users.list(actor.role);
  }

  @Post("users")
  @ApiReturns("CreatedAccount", { status: 201 })
  @RequirePermission("users:create")
  @ApiOperation({ summary: "Créer un utilisateur (règles d'attribution appliquées côté serveur)" })
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateUserDto) {
    return this.users.create(actor.role, actor.username, dto);
  }

  @Patch("users/:id")
  @ApiReturns("ManagedUserPublic")
  @RequirePermission("users:update")
  @ApiOperation({ summary: "Modifier un utilisateur (nom, grade, rôles)" })
  update(@CurrentUser() actor: AuthUser, @Param("id") id: string, @Body() dto: UpdateUserDto) {
    return this.users.update(actor.role, id, dto);
  }

  @Delete("users/:id")
  @ApiReturns("UserDeleted")
  @RequirePermission("users:delete")
  @ApiOperation({ summary: "Supprimer un utilisateur" })
  remove(@CurrentUser() actor: AuthUser, @Param("id") id: string) {
    this.users.remove(actor.role, actor.username, id);
    return { deleted: true as const };
  }

  @Post("users/:id/active")
  @ApiReturns("ManagedUserPublic", { status: 201 })
  @RequirePermission("users:update")
  @ApiOperation({ summary: "Activer/suspendre un compte (Super Admin) — activation forcée possible" })
  setActive(@CurrentUser() actor: AuthUser, @Param("id") id: string, @Body() dto: SetActiveDto) {
    return this.users.setActive(actor.role, id, dto.active);
  }

  @Post("users/:id/reset-code")
  @ApiReturns("TempCode", { status: 201 })
  @RequirePermission("users:update")
  @ApiOperation({ summary: "Régénérer le code temporaire d'un compte" })
  resetCode(@CurrentUser() actor: AuthUser, @Param("id") id: string) {
    return this.users.resetCode(actor.role, id);
  }

  @Get("users/:id/temp-code")
  @ApiReturns("TempCode")
  @RequirePermission("users:view")
  @ApiOperation({ summary: "Consulter le code temporaire (Admin/Super Admin)" })
  tempCode(@CurrentUser() actor: AuthUser, @Param("id") id: string) {
    return this.users.revealCode(actor.role, id);
  }

  /**
   * Lecture ouverte à tout compte connecté : c'est cette matrice qui dit à
   * chaque poste quels modules son rôle voit. Elle ne porte aucun compte, et
   * seule son écriture relève de la gestion des utilisateurs.
   */
  @Get("role-features")
  @ApiReturns("RoleFeatures")
  @SelfService()
  @ApiOperation({ summary: "Matrice rôle → fonctionnalités (tout compte connecté)" })
  roleFeatures() {
    return this.users.getRoleFeatures();
  }

  @Patch("role-features/:role")
  @ApiReturns("RoleFeatureSet")
  @RequirePermission("users:update")
  @ApiOperation({ summary: "Activer/désactiver une fonctionnalité pour un rôle (Super Admin)" })
  setRoleFeature(@Param("role") role: string, @Body() dto: ToggleRoleFeatureDto) {
    if (!isRole(role)) throw new BadRequestException(`Rôle inconnu : ${role}`);
    return this.users.setRoleFeature(role as Role, dto.feature, dto.enabled);
  }
}
