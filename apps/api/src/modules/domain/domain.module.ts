import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DRIZZLE } from "@/db/database.module";
import type { Db } from "@/db/client";
import type { DbDriver } from "@/config/configuration";
import { INCIDENTS_STORE, type IncidentsStore } from "@/modules/domain/incidents.store";
import { DrizzleIncidentsStore } from "@/modules/domain/incidents.drizzle.store";
import { NOTIFICATION_GATEWAY } from "@/common/ports/notification-gateway.port";
import { LogNotificationGateway } from "@/common/notifications/log-notification.gateway";
import { SmtpNotificationGateway, smtpConfigFromEnv } from "@/common/notifications/smtp-notification.gateway";
import { IamModule } from "@/modules/iam/iam.module";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { RiskService } from "@/modules/domain/risk.service";
import { CatalogService } from "@/modules/domain/catalog.service";
import { IncidentTypesService } from "@/modules/domain/incident-types.service";
import { SubIncidentTypesService } from "@/modules/domain/sub-incident-types.service";
import { SeismicService } from "@/modules/domain/seismic.service";
import { SeismicAlertsService } from "@/modules/domain/seismic-alerts.service";
import { WeatherService } from "@/modules/domain/weather.service";
import { FloodService } from "@/modules/domain/flood.service";
import { DeploymentService } from "@/modules/domain/deployment.service";
import { AssignmentsService } from "@/modules/domain/assignments.service";
import { ClosingService } from "@/modules/domain/closing.service";
import { CommandService } from "@/modules/domain/command.service";
import { BodyNotices } from "@/modules/domain/body-notices";
import { DeathsService } from "@/modules/domain/deaths.service";
import { MeansNotices } from "@/modules/domain/means-notices";
import { ReportNotices } from "@/modules/domain/report-notices";
import { ReportReminders } from "@/modules/domain/report-reminders";
import { DeclarationService } from "@/modules/domain/declaration.service";
import { CommandController } from "@/modules/domain/http/command.controller";
import { LeadsService } from "@/modules/domain/leads.service";
import { IncidentsController } from "@/modules/domain/http/incidents.controller";
import { ContactsController } from "@/modules/domain/http/contacts.controller";
import { ResourcesController } from "@/modules/domain/http/resources.controller";
import { HospitalsController } from "@/modules/domain/http/hospitals.controller";
import { DashboardController } from "@/modules/domain/http/dashboard.controller";
import { EnvironmentController } from "@/modules/domain/http/environment.controller";
import { PostsController } from "@/modules/domain/http/posts.controller";

@Module({
  // Le déploiement écrit dans le REGISTRE DES COMPTES : le domaine a donc besoin
  // de l'IAM. Le sens inverse n'existe pas (`IamModule` n'importe pas le
  // domaine), donc pas de cycle et pas de `forwardRef`.
  imports: [IamModule],
  controllers: [
    PostsController, IncidentsController, CommandController, ContactsController, ResourcesController, HospitalsController, DashboardController, EnvironmentController],
  providers: [
    // Les alertes adressées (`NoticesService`) viennent du module temps réel,
    // global : l'IAM les émet aussi, et il ne peut pas dépendre du domaine.
    // La passerelle de notification : SMTP dès que `SMTP_HOST` est défini
    // (mailpit en développement, relais de l'organisme en production), sinon la
    // journalisation — qui DIT qu'elle n'envoie rien (registre R-5).
    {
      provide: NOTIFICATION_GATEWAY,
      useFactory: () => {
        const smtp = smtpConfigFromEnv();
        return smtp ? new SmtpNotificationGateway(smtp) : new LogNotificationGateway();
      },
    },
    // Incidents en PostgreSQL quand la base est là ; sinon `null` et
    // DomainService garde l'instantané JSON (développement, tests).
    {
      provide: INCIDENTS_STORE,
      inject: [ConfigService, DRIZZLE],
      useFactory: (config: ConfigService, db: Db | null): IncidentsStore | null =>
        config.get<DbDriver>("dbDriver") === "postgres" && db ? new DrizzleIncidentsStore(db) : null,
    },
    DomainService, VisibilityService, MeansViewService, DeploymentService, AssignmentsService, ClosingService, CommandService, ReportNotices, ReportReminders, MeansNotices, BodyNotices, DeathsService, DeclarationService, LeadsService, RiskService, CatalogService, IncidentTypesService, SubIncidentTypesService, SeismicService, SeismicAlertsService, WeatherService, FloodService],
  exports: [NOTIFICATION_GATEWAY, DomainService, VisibilityService, MeansViewService, DeploymentService, AssignmentsService, ClosingService, CommandService, DeclarationService, LeadsService, MeansNotices, BodyNotices, DeathsService, RiskService, CatalogService, IncidentTypesService, SubIncidentTypesService, SeismicService, SeismicAlertsService, WeatherService, FloodService],
})
export class DomainModule {}
