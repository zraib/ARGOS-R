// ============================================================================
// lib/store/slices/ai.ts — assistant IA : journal du Copilot, état de
// l'assistant, préférence de modèle
//
// Le poste ne joint pas le modèle de langage : il pose ses questions à l'API.
// Ce qui s'annonce ne vient pas d'ici mais de la vigilance (`anticipation.ts`).
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { fetchAssistantStatus, type AssistantStatus } from "@/lib/ai/client";
import { AI_MODEL_PREF_KEY, saveAiLogFor, clearAiLogFor, AiMessage } from "@/lib/store/shared";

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
}

export const createAiSlice: StateCreator<ArgosState, [], [], AiSlice> = (set, get) => ({
  aiLog: [],
  assistantStatus: null,
  aiModelPref: "",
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
});
