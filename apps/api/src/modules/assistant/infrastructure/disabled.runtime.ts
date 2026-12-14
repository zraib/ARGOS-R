// ============================================================================
// IRIS — runtime absent (`LLM_URL=off`)
//
// Une station sans modèle de langage fonctionne : chaque écran a sa réponse
// calculée sans modèle. Cet adaptateur le dit, sans tenter le moindre appel.
// ============================================================================

import type { LlmRuntime, RuntimeChatResult, RuntimeModel } from "@/modules/assistant/ports/llm-runtime.port";

const OFF: RuntimeChatResult = { ok: false, text: "", error: "assistant désactivé sur cette station (LLM_URL=off)" };

export class DisabledRuntime implements LlmRuntime {
  readonly kind = "off" as const;
  readonly label = "Désactivé";
  readonly endpoint = "";

  async listModels(): Promise<RuntimeModel[] | null> {
    return null;
  }

  async chat(): Promise<RuntimeChatResult> {
    return OFF;
  }

  async stream(): Promise<RuntimeChatResult> {
    return OFF;
  }

  async warm(): Promise<void> {
    /* rien à préchauffer */
  }
}
