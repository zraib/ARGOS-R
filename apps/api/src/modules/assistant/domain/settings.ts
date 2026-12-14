// ============================================================================
// IRIS — réglages de l'assistant, tenus par le serveur
//
// Ils vivaient dans le navigateur de chaque poste (localStorage) : deux postes
// pouvaient parler à deux modèles différents, et le point d'accès du runtime
// se réglait depuis la page. Désormais la station a UN réglage, posé par
// l'administrateur et appliqué à tous. L'adresse du runtime n'en fait plus
// partie : elle se fixe sur la station (`LLM_URL`), jamais depuis un écran —
// sinon un compte administrateur pourrait faire appeler au serveur n'importe
// quelle adresse du réseau.
// ============================================================================

export interface AssistantSettings {
  /** Modèle de la station ; vide = celui de `LLM_MODEL`. */
  model: string;
  /** Température d'échantillonnage (0 = déterministe). */
  temperature: number;
  /** Consigne du Copilot ; vide = celle d'IRIS. */
  systemPrompt: string;
  /** Dernière modification (ISO 8601), et par qui. */
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_TEMPERATURE = 0.2;

export const SETTINGS_LIMITS = {
  modelChars: 200,
  temperatureMax: 1.5,
  systemPromptChars: 12_000,
} as const;

/** Un nom de modèle tel que les runtimes les écrivent : `qwen2.5:14b`, `org/modele-7b`. */
// Lettres, chiffres et `._:/@+-` (Ollama « qwen2.5:14b », vLLM « Qwen/Qwen2.5-14B ») ;
// ni « // » ni « .. » : un nom de modèle n'est jamais une adresse ni un chemin.
const MODEL_NAME = /^(?!.*\/\/)(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._:/@+-]*$/;

export function isModelName(v: string): boolean {
  return v.length <= SETTINGS_LIMITS.modelChars && MODEL_NAME.test(v);
}

export function defaultSettings(): AssistantSettings {
  return { model: "", temperature: DEFAULT_TEMPERATURE, systemPrompt: "" };
}

/** Relit des réglages enregistrés : tout champ illisible reprend sa valeur par défaut. */
export function restoreSettings(raw: Partial<AssistantSettings> | null | undefined): AssistantSettings {
  const d = defaultSettings();
  if (!raw || typeof raw !== "object") return d;
  const model = typeof raw.model === "string" && (raw.model === "" || isModelName(raw.model)) ? raw.model : d.model;
  const temperature =
    typeof raw.temperature === "number" && Number.isFinite(raw.temperature)
      ? Math.min(SETTINGS_LIMITS.temperatureMax, Math.max(0, raw.temperature))
      : d.temperature;
  const systemPrompt = typeof raw.systemPrompt === "string" ? raw.systemPrompt.slice(0, SETTINGS_LIMITS.systemPromptChars) : d.systemPrompt;
  return {
    model,
    temperature,
    systemPrompt,
    ...(typeof raw.updatedAt === "string" ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === "string" ? { updatedBy: raw.updatedBy } : {}),
  };
}

/** Une modification demandée par l'administrateur. */
export type SettingsPatch = Partial<Pick<AssistantSettings, "model" | "temperature" | "systemPrompt">>;

/** Applique une modification ; rend le motif du refus si elle est invalide. */
export function applySettingsPatch(
  current: AssistantSettings,
  patch: SettingsPatch,
  by: string,
  at: Date,
): { settings: AssistantSettings } | { error: string } {
  const next: AssistantSettings = { ...current };
  if (patch.model !== undefined) {
    const model = patch.model.trim();
    if (model !== "" && !isModelName(model)) return { error: "Nom de modèle invalide." };
    next.model = model;
  }
  if (patch.temperature !== undefined) {
    if (!Number.isFinite(patch.temperature) || patch.temperature < 0 || patch.temperature > SETTINGS_LIMITS.temperatureMax) {
      return { error: `La température va de 0 à ${SETTINGS_LIMITS.temperatureMax}.` };
    }
    next.temperature = Math.round(patch.temperature * 100) / 100;
  }
  if (patch.systemPrompt !== undefined) {
    if (patch.systemPrompt.length > SETTINGS_LIMITS.systemPromptChars) {
      return { error: `La consigne dépasse ${SETTINGS_LIMITS.systemPromptChars} caractères.` };
    }
    next.systemPrompt = patch.systemPrompt;
  }
  next.updatedAt = at.toISOString();
  next.updatedBy = by;
  return { settings: next };
}

/**
 * Le modèle à employer : la préférence d'un opérateur autorisé si elle est
 * installée, sinon celui de la station, sinon `LLM_MODEL`, sinon le premier
 * modèle installé. Un modèle réglé mais absent du runtime faisait échouer
 * chaque appel en silence : on se rabat sur un modèle présent, et on le dit.
 */
export function chooseModel(opts: {
  preferred?: string;
  configured: string;
  envDefault: string;
  installed: readonly string[] | null;
}): { model: string; fallback: boolean } {
  const { preferred, configured, envDefault, installed } = opts;
  const wanted = configured || envDefault;
  if (!installed) return { model: wanted, fallback: false };
  const find = (name: string | undefined) => (name ? installed.find((i) => sameModel(i, name)) : undefined);
  const pref = find(preferred);
  if (pref) return { model: pref, fallback: false };
  const station = find(wanted);
  if (station) return { model: station, fallback: false };
  if (installed.length > 0) return { model: installed[0], fallback: wanted !== "" };
  return { model: wanted, fallback: false };
}

/** Ollama sous-entend l'étiquette `:latest` : `llama3` et `llama3:latest` sont le même modèle. */
export function sameModel(a: string, b: string): boolean {
  const tag = (s: string) => (s.includes(":") ? s : `${s}:latest`);
  return tag(a.trim()) === tag(b.trim());
}
