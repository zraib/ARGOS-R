// ============================================================================
// lib/store/slices/scenarios.ts — registre des scénarios tenu par le serveur (ADR 0100)
//
// Tranche du magasin Zustand. Le serveur garde les scénarios ; chaque geste
// (inscrire, modifier l'hypothèse, enregistrer un résultat, écrire la leçon,
// relier, archiver, retirer) renvoie le registre entier, qui remplace celui du
// magasin. Les autres postes l'apprennent par le flux temps réel
// (`scenarios`), qui relance `loadScenarios`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { ScenarioContentBody, ScenarioLinkBody, ScenarioResultBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { messageOf } from "@/lib/store/slices/roster";
import type { ScenarioStatus, ScenariosRegisterView } from "@/lib/scenarios";

/** Pourquoi un geste n'a pas abouti. */
export type ScenariosFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type ScenariosResult = { ok: true } | { ok: false; reason: ScenariosFailure; /** Le motif écrit par le serveur, dans la langue de l'écran. */ message?: string };

export interface ScenariosSlice {
  /** Le registre servi par `/scenarios` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  scenariosRegister: ScenariosRegisterView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  scenariosStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit le registre — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadScenarios: () => Promise<void>;
  /** Inscrit un scénario (brouillon). */
  createScenario: (body: ScenarioContentBody) => Promise<ScenariosResult>;
  /** Modifie l'hypothèse ; changer l'aléa, le lieu ou les paramètres retire le résultat. */
  editScenario: (id: string, body: ScenarioContentBody) => Promise<ScenariosResult>;
  /** Enregistre le résultat d'un calcul, avec le modèle qui le produit. */
  recordScenarioResult: (id: string, body: ScenarioResultBody) => Promise<ScenariosResult>;
  /** Écrit la leçon : le scénario devient « exploité ». */
  writeScenarioLesson: (id: string, text: string) => Promise<ScenariosResult>;
  /** Relie ce que la leçon a fait écrire : un plan, un exercice. */
  linkScenario: (id: string, body: ScenarioLinkBody) => Promise<ScenariosResult>;
  /** Archive un scénario, ou le rouvre là où il en était. */
  setScenarioStatus: (id: string, status: ScenarioStatus) => Promise<ScenariosResult>;
  /** Retire un scénario (Super Administrateur). */
  deleteScenario: (id: string) => Promise<ScenariosResult>;
}

function failure(status: number | undefined): ScenariosFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/**
 * Une lecture à la fois : le flux temps réel et l'écran peuvent la demander
 * ensemble. Une demande faite pendant une lecture en relance une à la fin.
 */
let enCours: Promise<void> | null = null;
let encore = false;
/**
 * Compte les gestes aboutis : une lecture partie AVANT un geste et revenue
 * après lui porte l'état d'avant ; elle est ignorée.
 */
let gestes = 0;

export const createScenariosSlice: StateCreator<ArgosState, [], [], ScenariosSlice> = (set, get) => {
  /** Applique la réponse d'un geste : le registre rendu remplace le précédent. */
  const apply = async (call: () => Promise<{ data?: ScenariosRegisterView; error?: unknown; response: Response }>): Promise<ScenariosResult> => {
    try {
      const res = await call();
      if (!res.data) {
        // Scénario retiré, ou changé d'état, sur un autre poste : on relit.
        if (res.response.status === 404 || res.response.status === 409) void get().loadScenarios();
        const message = messageOf(res.error);
        return { ok: false, reason: failure(res.response.status), ...(message ? { message } : {}) };
      }
      gestes += 1;
      set({ scenariosRegister: res.data, scenariosStatus: "ready" });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    scenariosRegister: null,
    scenariosStatus: "idle",
    loadScenarios: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend ; l'écran relance quand ils arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "scenarios:view")) {
        set({ scenariosRegister: null, scenariosStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().scenariosRegister === null) set({ scenariosStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getScenarios();
          if (avant !== gestes) return;
          if (res.data) set({ scenariosRegister: res.data, scenariosStatus: "ready" });
          else if (res.response.status === 403) set({ scenariosRegister: null, scenariosStatus: "denied" });
          // Serveur muet : le dernier registre lu reste affiché.
          else set((s) => ({ scenariosStatus: s.scenariosRegister ? "ready" : "error" }));
        } catch {
          set((s) => ({ scenariosStatus: s.scenariosRegister ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadScenarios();
        }
      });
      return enCours;
    },
    createScenario: (body) => apply(() => api.createScenario(body)),
    editScenario: (id, body) => apply(() => api.editScenario(id, body)),
    recordScenarioResult: (id, body) => apply(() => api.recordScenarioResult(id, body)),
    writeScenarioLesson: (id, text) => apply(() => api.writeScenarioLesson(id, text)),
    linkScenario: (id, body) => apply(() => api.linkScenario(id, body)),
    setScenarioStatus: (id, status) => apply(() => api.setScenarioStatus(id, status)),
    deleteScenario: (id) => apply(() => api.deleteScenario(id)),
  };
};
