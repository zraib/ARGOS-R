import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { LoggerModule } from "nestjs-pino";
import { LanguageFilter } from "@/common/i18n/language.filter";
import { httpLogRedaction } from "@/common/logging/redact";
import configuration from "@/config/configuration";
import { JwtAuthGuard } from "@/common/guards/jwt-auth.guard";
import { PermissionsGuard } from "@/common/guards/permissions.guard";
import { ScopeGuard } from "@/common/guards/scope.guard";
import { AuditInterceptor } from "@/common/interceptors/audit.interceptor";
import { DatabaseModule } from "@/db/database.module";
import { AuditModule } from "@/modules/audit/audit.module";
import { HealthModule } from "@/modules/health/health.module";
import { IamModule } from "@/modules/iam/iam.module";
import { FlagsModule } from "@/modules/flags/flags.module";
import { DomainModule } from "@/modules/domain/domain.module";
import { CommsModule } from "@/modules/comms/comms.module";
import { OrdersModule } from "@/modules/orders/orders.module";
import { AviationModule } from "@/modules/aviation/aviation.module";
import { NrbcModule } from "@/modules/nrbc/nrbc.module";
import { TrackingModule } from "@/modules/tracking/tracking.module";
import { RealtimeModule } from "@/modules/realtime/realtime.module";
import { MissionsModule } from "@/modules/missions/missions.module";
import { IncidentDashboardModule } from "@/modules/incident-dashboard/incident-dashboard.module";
import { AssistantModule } from "@/modules/assistant/assistant.module";
import { OrsecModule } from "@/modules/orsec/orsec.module";
import { PointsModule } from "@/modules/points/points.module";
import { ReleasesModule } from "@/modules/releases/releases.module";
import { ExercisesModule } from "@/modules/exercises/exercises.module";
import { BriefingsModule } from "@/modules/briefings/briefings.module";
import { LogbookModule } from "@/modules/logbook/logbook.module";
import { SketchesModule } from "@/modules/sketches/sketches.module";
import { TracingsModule } from "@/modules/tracings/tracings.module";
import { SignalsModule } from "@/modules/signals/signals.module";
import { DamageModule } from "@/modules/damage/damage.module";
import { IcsModule } from "@/modules/ics/ics.module";
import { AnalyticsModule } from "@/modules/analytics/analytics.module";
import { DispatchModule } from "@/modules/dispatch/dispatch.module";
import { InventoryModule } from "@/modules/inventory/inventory.module";
import { RosterModule } from "@/modules/roster/roster.module";
import { FieldHospitalsModule } from "@/modules/field-hospitals/field-hospitals.module";
import { FieldStockModule } from "@/modules/field-stock/field-stock.module";
import { TransportModule } from "@/modules/transport/transport.module";
import { VoiceModule } from "@/modules/voice/voice.module";
import { PlansModule } from "@/modules/plans/plans.module";
import { FamiliesModule } from "@/modules/families/families.module";
import { TriageModule } from "@/modules/triage/triage.module";
import { EngagementsModule } from "@/modules/engagements/engagements.module";
import { AnticipationModule } from "@/modules/anticipation/anticipation.module";
import { SimulationsModule } from "@/modules/simulations/simulations.module";
import { CapacityHistoryModule } from "@/modules/capacity-history/capacity-history.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    LoggerModule.forRoot({
      pinoHttp: {
        transport: process.env.NODE_ENV === "production" ? undefined : { target: "pino-pretty", options: { singleLine: true } },
        autoLogging: true,
        // Jamais de jeton de session ni de cookie en clair dans le journal.
        ...httpLogRedaction(),
      },
    }),
    DatabaseModule,
    AuditModule,
    HealthModule,
    IamModule,
    FlagsModule,
    DomainModule,
    CommsModule,
    OrdersModule,
    AviationModule,
    NrbcModule,
    TrackingModule,
    RealtimeModule,
    MissionsModule,
    IncidentDashboardModule,
    AssistantModule,
    OrsecModule,
    DamageModule,
    SignalsModule,
    PointsModule,
    ReleasesModule,
    TracingsModule,
    SketchesModule,
    LogbookModule,
    BriefingsModule,
    ExercisesModule,
    PlansModule,
    TriageModule,
    FamiliesModule,
    IcsModule,
    AnalyticsModule,
    DispatchModule,
    InventoryModule,
    RosterModule,
    FieldHospitalsModule,
    FieldStockModule,
    TransportModule,
    VoiceModule,
    EngagementsModule,
    CapacityHistoryModule,
    AnticipationModule,
    SimulationsModule,
  ],
  providers: [
    // Ordre : authentification (JWT), autorisation par rôle (RBAC), puis
    // cantonnement au périmètre affecté (ABAC). Global = default-deny.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: ScopeGuard },
    // Journalisation automatique des mutations dans le journal d'audit chaîné.
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    // Un refus part vers l'écran dans sa langue (ADR 0079).
    { provide: APP_FILTER, useClass: LanguageFilter },
  ],
})
export class AppModule {}
