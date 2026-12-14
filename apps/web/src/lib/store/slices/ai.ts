// ============================================================================
// lib/store/slices/ai.ts — assistant IA : journal du Copilot, état de
// l'assistant, préférence de modèle, prévisions (risques, situation)
//
// Le poste ne joint plus le modèle de langage : il lit ce que l'API calcule.
// Les prévisions sont calculées UNE fois par le serveur pour tous les postes,
// par état des données ; tant que le modèle calcule (`pending`), l'écran montre
// le résultat du moteur de règles, puis relit quand le serveur l'annonce (flux
// temps réel `forecasts`) — ou, faute de flux, à intervalles croissants.
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { fetchAssistantStatus, type AssistantStatus } from "@/lib/ai/client";
import type { RiskPrediction } from "@/lib/ai/risk/types";
import type { SituationalAwareness } from "@/lib/ai/situational/types";
import { AI_MODEL_PREF_KEY, saveAiLogFor, clearAiLogFor, AiMessage } from "@/lib/store/shared";

/** Relectures de secours tant qu'un calcul du modèle est annoncé en cours (s'il n'y a pas de flux temps réel). */
const PENDING_RETRY_MS = [15_000, 30_000, 60_000, 120_000];

export interface AiSlice {
  // --- assistant IA (journal d'audit) ---
  aiLog: AiMessage[];
  pushAi: (msg: Omit<AiMessage, "id" | "at">) => string;
  /**
   * `persist: false` pendant un flux : chaque jeton reçu réécrivait TOUT le
   * journal dans `localStorage` (sérialisation synchrone sur le fil principal,
   * des dizaines de fois par seconde). On ne persiste qu'à la fin du flux.
   */
  updateAi: (id: string, patch: Partial<AiMessage>, opts?: { persist?: boolean }) => void;
  clearAi: () => void;
  // --- état de l'assistant, vu par l'API ---
  /** `null` tant qu'il n'a pas été lu, ou si le compte n'a pas l'assistant. */
  assistantStatus: AssistantStatus | null;
  loadAssistantStatus: () => Promise<AssistantStatus | null>;
  /**
   * Modèle préféré du compte pour le Copilot (vide = celui de la station).
   * Gardé sur le poste ; le serveur ne le retient que si le compte peut choisir
   * (`assistant:update`) et que le modèle est installé.
   */
  aiModelPref: string;
  setAiModelPref: (model: string) => void;
  // --- Prévisions : prédictions de risques ---
  /** Prédictions du serveur (modèle de langage, ou moteur de règles). Triées score décroissant. */
  riskPredictions: RiskPrediction[];
  /** true = module activé (feature flag). Toggleable par Super Admin dans settings. */
  riskModuleOn: boolean;
  /** Origine des prédictions affichées. */
  riskEngine: "deterministic" | "ai_model";
  /** Modèle qui a produit les prédictions (origine `ai_model`). */
  riskAIModel?: string;
  /** Pourquoi le modèle n'a pas servi (le moteur de règles a pris le relais). */
  riskAIError?: string;
  /** Le modèle calcule pour l'état actuel des données. */
  riskLoadingAI: boolean;
  // --- Prévisions : conscience situationnelle ---
  situationalAwareness: SituationalAwareness | null;
  situationalLoadingAI: boolean;
  situationalModel?: string;
  /** Relit les prédictions de risques (alias de `loadForecasts`, gardé pour les appelants). */
  recomputeRiskPredictions: () => void;
  /** Relit les deux prévisions auprès de l'API (compte qui lit la situation nationale). */
  loadForecasts: () => Promise<void>;
  /** « Actualiser » : le modèle recalcule même si les données n'ont pas changé. */
  refreshForecasts: () => Promise<void>;
  /** Valide une prédiction par un opérateur humain (obligatoire per spec). */
  validateRiskPrediction: (id: string, validator?: string) => void;
  /** Ignore/masque une prédiction (considérée non pertinente par l'opérateur). */
  dismissRiskPrediction: (id: string) => void;
  /** Active/désactive globalement le module (feature flag). */
  toggleRiskModule: (enabled?: boolean) => void;
}

/** Relecture de secours en attente, et rang de la prochaine. */
const pendingRetry = { timer: null as ReturnType<typeof setTimeout> | null, step: 0 };

export const createAiSlice: StateCreator<ArgosState, [], [], AiSlice> = (set, get) => ({
  aiLog: [],
  assistantStatus: null,
  aiModelPref: "",
  riskPredictions: [],
  riskModuleOn: true,
  riskEngine: "deterministic",
  riskAIModel: undefined,
  riskAIError: undefined,
  riskLoadingAI: false,
  situationalAwareness: null,
  situationalLoadingAI: false,
  situationalModel: undefined,
  pushAi: (msg) => {
    const d = new Date();
    const at = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const id = `AI-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const state = get();
    const userMatricule = state.sessionUser?.matricule;
    const next = [...state.aiLog, { ...msg, id, at }];
    saveAiLogFor(userMatricule, next);
    set({ aiLog: next });
    return id;
  },
  updateAi: (id, patch, opts) =>
    set((s) => {
      const next = s.aiLog.map((mo) => (mo.id === id ? { ...mo, ...patch } : mo));
      if (opts?.persist !== false) saveAiLogFor(s.sessionUser?.matricule, next);
      return { aiLog: next };
    }),
  clearAi: () => {
    const state = get();
    clearAiLogFor(state.sessionUser?.matricule);
    set({ aiLog: [] });
  },
  loadAssistantStatus: async () => {
    const status = await fetchAssistantStatus();
    set({ assistantStatus: status });
    return status;
  },
  setAiModelPref: (model) => {
    const v = model.trim();
    if (typeof window !== "undefined") {
      if (v) localStorage.setItem(AI_MODEL_PREF_KEY, v);
      else localStorage.removeItem(AI_MODEL_PREF_KEY);
    }
    set({ aiModelPref: v });
  },
  // ============================================================
  // Prévisions (calculées par le serveur)
  // ============================================================
  recomputeRiskPredictions: () => {
    void get().loadForecasts();
  },
  loadForecasts: async () => {
    if (pendingRetry.timer) {
      clearTimeout(pendingRetry.timer);
      pendingRetry.timer = null;
    }
    // Réservé à la situation nationale : un rôle qui ne la lit pas n'envoie rien.
    if (!mayRead(await loadMyPermissions(), "dashboard:view")) return;
    const moduleOn = get().riskModuleOn;
    const [risk, situation] = await Promise.all([
      moduleOn ? api.getRiskForecast().catch(() => null) : Promise.resolve(null),
      api.getSituationForecast().catch(() => null),
    ]);
    const r = risk?.data;
    const sa = situation?.data;
    set((s) => ({
      ...(r && s.riskModuleOn
        ? {
            riskPredictions: r.predictions.map((p) => ({ ...p, origin: p.origin ?? r.origin })) as RiskPrediction[],
            riskEngine: r.origin,
            riskAIModel: r.model,
            riskAIError: r.error,
            riskLoadingAI: r.pending,
          }
        : {}),
      ...(sa
        ? {
            situationalAwareness: sa.awareness as SituationalAwareness,
            situationalModel: sa.model,
            situationalLoadingAI: sa.pending,
          }
        : {}),
    }));
    // Le modèle calcule : le flux temps réel préviendra ; à défaut, on relit
    // à intervalles croissants, et on s'arrête après quatre essais.
    if (r?.pending || sa?.pending) {
      const delay = PENDING_RETRY_MS[pendingRetry.step];
      if (delay !== undefined) {
        pendingRetry.step++;
        pendingRetry.timer = setTimeout(() => {
          pendingRetry.timer = null;
          void get().loadForecasts();
        }, delay);
      }
    } else {
      pendingRetry.step = 0;
    }
  },
  refreshForecasts: async () => {
    if (!mayRead(await loadMyPermissions(), "dashboard:view")) return;
    pendingRetry.step = 0;
    await api.refreshForecasts().catch(() => null);
    await get().loadForecasts();
  },
  validateRiskPrediction: (id, validator) =>
    set((s) => ({
      riskPredictions: s.riskPredictions.map((p) =>
        p.id === id ? { ...p, validatedByHuman: true, validatedBy: validator ?? p.validatedBy } : p,
      ),
    })),
  dismissRiskPrediction: (id) =>
    set((s) => ({
      riskPredictions: s.riskPredictions.map((p) =>
        p.id === id ? { ...p, dismissed: true } : p,
      ),
    })),
  toggleRiskModule: (enabled) => {
    const next = typeof enabled === "boolean" ? enabled : !get().riskModuleOn;
    set({ riskModuleOn: next, riskPredictions: [], riskEngine: "deterministic", riskAIError: undefined, riskLoadingAI: false });
    // Réactivation : les prédictions du serveur arrivent une fraction de seconde
    // plus tard, identiques pour tous les postes.
    if (next) void get().loadForecasts();
  },
});
