// ============================================================================
// IRIS — module « assistant » : RACINE DE COMPOSITION
//
// Seul endroit qui choisit le runtime de langage (Ollama, ou un serveur
// compatible OpenAI comme vLLM) d'après `LLM_PROVIDER` et `LLM_URL`, et où
// sont gardés les réglages. Le service et les contrôleurs ne voient que des
// ports.
//
// Dépend des modules que lit la première couche du Copilot (ADR 0030) : le
// domaine, les mouvements, le tableau ORSEC, les indicateurs et la vigilance
// (ADR 0086). Aucun module ne dépend de celui-ci.
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { DomainService } from "@/modules/domain/domain.service";
import { MeansViewService } from "@/modules/domain/means-view.service";
import { VisibilityService } from "@/modules/domain/visibility.service";
import { CatalogService } from "@/modules/domain/catalog.service";
import { SeismicService } from "@/modules/domain/seismic.service";
import { TransportModule } from "@/modules/transport/transport.module";
import { TransportService } from "@/modules/transport/application/transport.service";
import { TransportReaders } from "@/modules/transport/http/readers";
import { OrsecModule } from "@/modules/orsec/orsec.module";
import { OrsecService } from "@/modules/orsec/application/orsec.service";
import { AnticipationService } from "@/modules/anticipation/application/anticipation.service";
import { AnticipationModule } from "@/modules/anticipation/anticipation.module";
import { AnalyticsModule } from "@/modules/analytics/analytics.module";
import { AnalyticsService } from "@/modules/analytics/application/analytics.service";
import { AssistantService } from "@/modules/assistant/application/assistant.service";
import { CopilotService } from "@/modules/assistant/application/copilot.service";
import { AssistantController } from "@/modules/assistant/http/assistant.controller";
import { LLM_RUNTIME } from "@/modules/assistant/ports/llm-runtime.port";
import { ASSISTANT_CONFIG } from "@/modules/assistant/ports/assistant-config.port";
import { ASSISTANT_SETTINGS_STORE } from "@/modules/assistant/ports/settings-store.port";
import { COPILOT_DATA } from "@/modules/assistant/ports/copilot-data.port";
import { assistantConfigFromEnv, runtimeFromEnv } from "@/modules/assistant/infrastructure/runtime.factory";
import { SnapshotSettingsStore } from "@/modules/assistant/infrastructure/snapshot-settings.store";
import { ModuleCopilotData } from "@/modules/assistant/infrastructure/module-copilot-data";

@Module({
  imports: [DomainModule, TransportModule, OrsecModule, AnalyticsModule, AnticipationModule],
  controllers: [AssistantController],
  providers: [
    { provide: LLM_RUNTIME, useFactory: () => runtimeFromEnv() },
    { provide: ASSISTANT_CONFIG, useFactory: () => assistantConfigFromEnv() },
    { provide: ASSISTANT_SETTINGS_STORE, useClass: SnapshotSettingsStore },
    AssistantService,
    {
      provide: COPILOT_DATA,
      useFactory: (
        domain: DomainService,
        visibility: VisibilityService,
        means: MeansViewService,
        catalog: CatalogService,
        seismic: SeismicService,
        transport: TransportService,
        orsec: OrsecService,
        analytics: AnalyticsService,
        anticipation: AnticipationService,
        convoys: TransportReaders,
      ) => new ModuleCopilotData({ domain, visibility, means, catalog, seismic, transport, convoys, orsec, analytics, anticipation }),
      inject: [DomainService, VisibilityService, MeansViewService, CatalogService, SeismicService, TransportService, OrsecService, AnalyticsService, AnticipationService, TransportReaders],
    },
    CopilotService,
  ],
  exports: [AssistantService],
})
export class AssistantModule {}
