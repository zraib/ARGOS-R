// ============================================================================
// IRIS — port de persistance des réglages de l'assistant
// ============================================================================

import type { AssistantSettings } from "@/modules/assistant/domain/settings";

export const ASSISTANT_SETTINGS_STORE = Symbol("ASSISTANT_SETTINGS_STORE");

export interface AssistantSettingsStore {
  /** Réglages enregistrés, ou `null` si personne n'en a encore posé. */
  load(): Partial<AssistantSettings> | null;
  save(settings: AssistantSettings): void;
}
