import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { AuditService } from "@/modules/audit/audit.service";
import { RequirePermission } from "@/common/decorators/require-permission.decorator";

@ApiTags("audit")
@ApiBearerAuth()
@Controller("audit")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiReturns("AuditEntry", { array: true, description: "Entrées les plus récentes (chaînées par hash)." })
  @RequirePermission("audit:view")
  @ApiOperation({ summary: "Lister les entrées du journal d'audit (rôle Auditeur/Super Admin)" })
  list(@Query("limit") limit?: string) {
    return this.audit.list(limit ? parseInt(limit, 10) : 100);
  }

  @Get("verify")
  @ApiReturns("AuditVerification")
  @RequirePermission("audit:view")
  @ApiOperation({ summary: "Vérifier l'intégrité de la chaîne d'audit (tamper-evidence)" })
  verify() {
    return this.audit.verify();
  }
}
