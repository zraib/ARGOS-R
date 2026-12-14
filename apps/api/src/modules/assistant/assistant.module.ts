// ============================================================================
// IRIS — module « assistant » : RACINE DE COMPOSITION
//
// Seul endroit qui choisit le runtime de langage (Ollama, ou un serveur
// compatible OpenAI comme vLLM) d'après `LLM_PROVIDER` et `LLM_URL`, et où
// sont gardés les réglages. Le service et les contrôleurs ne voient que des
// ports.
//
// Dépend du domaine (les données des prévisions) et du module temps réel
// (global) pour prévenir les postes. Aucun module ne dépend de celui-ci.
// ============================================================================

import { Module } from "@nestjs/common";
import { DomainModule } from "@/modules/domain/domain.module";
import { AssistantService } from "@/modules/assistant/application/assistant.service";
import { ForecastsService } from "@/modules/assistant/application/forecasts.service";
import { AssistantController } from "@/modules/assistant/http/assistant.controller";
import { ForecastsController } from "@/modules/assistant/http/forecasts.controller";
import { LLM_RUNTIME } from "@/modules/assistant/ports/llm-runtime.port";
import { ASSISTANT_CONFIG } from "@/modules/assistant/ports/assistant-config.port";
import { ASSISTANT_SETTINGS_STORE } from "@/modules/assistant/ports/settings-store.port";
import { assistantConfigFromEnv, runtimeFromEnv } from "@/modules/assistant/infrastructure/runtime.factory";
import { SnapshotSettingsStore } from "@/modules/assistant/infrastructure/snapshot-settings.store";

@Module({
  imports: [DomainModule],
  controllers: [AssistantController, ForecastsController],
  providers: [
    { provide: LLM_RUNTIME, useFactory: () => runtimeFromEnv() },
    { provide: ASSISTANT_CONFIG, useFactory: () => assistantConfigFromEnv() },
    { provide: ASSISTANT_SETTINGS_STORE, useClass: SnapshotSettingsStore },
    AssistantService,
    ForecastsService,
  ],
  exports: [AssistantService],
})
export class AssistantModule {}
