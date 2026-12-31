import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { FieldHospitalsModule } from "@/modules/field-hospitals/field-hospitals.module";
import { MissionsModule } from "@/modules/missions/missions.module";
import { TriageModule } from "@/modules/triage/triage.module";
import { CareChainService } from "@/modules/incident-dashboard/care-chain.service";
import { IncidentDashboardService } from "@/modules/incident-dashboard/incident-dashboard.service";
import { IncidentDashboardController } from "@/modules/incident-dashboard/incident-dashboard.controller";

/**
 * Module de LECTURE d'une opération : son tableau de bord (lot V-3) et sa
 * chaîne de prise en charge (ADR 0049).
 *
 * Il dépend du domaine, des missions et du triage, et personne ne dépend de lui : c'est
 * précisément ce qui évite le cycle. `MissionsModule` importe déjà
 * `DomainModule` (pour enregistrer sa cascade de suppression), donc injecter
 * `MissionService` dans le domaine l'aurait refermé.
 *
 * N'exporte rien et n'écrit rien — un agrégat de lecture ne doit pas devenir un
 * point d'entrée d'écriture par commodité.
 */
@Module({
  imports: [DomainModule, FieldHospitalsModule, MissionsModule, TriageModule],
  controllers: [IncidentDashboardController],
  providers: [CareChainService, IncidentDashboardService],
})
export class IncidentDashboardModule {}
