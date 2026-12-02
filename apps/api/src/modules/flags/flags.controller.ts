import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { FlagsService } from "@/modules/flags/flags.service";
import { ToggleFlagDto } from "@/modules/flags/dto";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";
import { SelfService } from "@/common/decorators/self-service.decorator";

@ApiTags("flags")
@ApiBearerAuth()
@Controller("flags")
export class FlagsController {
  constructor(private readonly flags: FlagsService) {}

  /**
   * Lecture ouverte à tout compte connecté : un module coupé l'est pour TOUS
   * les rôles, et chaque poste doit le savoir pour le retirer de son menu.
   * Seule l'écriture relève des Paramètres.
   */
  @Get()
  @ApiReturns("FeatureFlags")
  @SelfService()
  @ApiOperation({ summary: "Lire la matrice des feature flags (tout compte connecté)" })
  all() {
    return this.flags.all();
  }

  @Patch(":key")
  @ApiReturns("FeatureFlags")
  @RequirePermission("settings:update")
  @ApiOperation({ summary: "Activer/désactiver un module (Super Admin) — audité" })
  @ApiResponse({ status: 404, description: "Clé inconnue : ce n'est pas un module pilotable." })
  toggle(@Param("key") key: string, @Body() dto: ToggleFlagDto) {
    return this.flags.set(key, dto.enabled);
  }
}
