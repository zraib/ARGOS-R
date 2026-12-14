// ============================================================================
// IRIS — réglages de l'assistant enregistrés avec l'état des modules
// (`state_snapshots` en base, ou le fichier `assistant.json`).
// ============================================================================

import { loadDevState, saveDevState } from "@/common/dev-store";
import type { AssistantSettings } from "@/modules/assistant/domain/settings";
import type { AssistantSettingsStore } from "@/modules/assistant/ports/settings-store.port";

const NAME = "assistant";

export class SnapshotSettingsStore implements AssistantSettingsStore {
  load(): Partial<AssistantSettings> | null {
    return loadDevState<Partial<AssistantSettings> | null>(NAME, null);
  }

  save(settings: AssistantSettings): void {
    saveDevState(NAME, settings);
  }
}
