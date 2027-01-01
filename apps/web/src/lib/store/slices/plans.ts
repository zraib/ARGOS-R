// ============================================================================
// lib/store/slices/plans.ts — registre des plans tenu par le serveur (ADR 0020 et 0084)
//
// Tranche du magasin Zustand. Le serveur garde les plans ; chaque geste
// (inscrire, modifier, changer d'état, déclencher, cocher une action, lever, retirer) renvoie le
// registre entier, qui remplace celui du magasin. Les autres postes
// l'apprennent par le flux temps réel (`plans`), qui relance `loadPlans`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { NewPlanBody, PlanContentBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { messageOf } from "@/lib/store/slices/roster";
import type { PlanStatus, PlansRegisterView } from "@/lib/plans";

/** Pourquoi un geste n'a pas abouti. */
export type PlansFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type PlansResult = { ok: true } | { ok: false; reason: PlansFailure; /** Le motif écrit par le serveur, dans la langue de l'écran. */ message?: string };

export interface PlansSlice {
  /** Le registre servi par `/plans` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  plansRegister: PlansRegisterView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  plansStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit le registre — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadPlans: () => Promise<void>;
  /** Inscrit un plan. */
  createPlan: (body: NewPlanBody) => Promise<PlansResult>;
  /** Modifie le contenu d'un plan (brouillon ou révision). */
  editPlan: (id: string, body: PlanContentBody) => Promise<PlansResult>;
  /** Fait changer un plan d'état. */
  setPlanStatus: (id: string, status: PlanStatus) => Promise<PlansResult>;
  /** Déclenche (true) un plan en vigueur, pour une opération ou à titre préventif, ou le lève (false). */
  setPlanActivation: (id: string, active: boolean, incidentId?: string) => Promise<PlansResult>;
  /** Coche une action d'un plan déclenché, ou la décoche. */
  setPlanActionDone: (id: string, actionId: string, done: boolean) => Promise<PlansResult>;
  /** Retire un plan (Super Administrateur). */
  deletePlan: (id: string) => Promise<PlansResult>;
}

function failure(status: number | undefined): PlansFailure {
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

export const createPlansSlice: StateCreator<ArgosState, [], [], PlansSlice> = (set, get) => {
  /** Applique la réponse d'un geste : le registre rendu remplace le précédent. */
  const apply = async (call: () => Promise<{ data?: PlansRegisterView; error?: unknown; response: Response }>): Promise<PlansResult> => {
    try {
      const res = await call();
      if (!res.data) {
        // Plan retiré, ou changé d'état, sur un autre poste : on relit.
        if (res.response.status === 404 || res.response.status === 409) void get().loadPlans();
        const message = messageOf(res.error);
        return { ok: false, reason: failure(res.response.status), ...(message ? { message } : {}) };
      }
      gestes += 1;
      set({ plansRegister: res.data, plansStatus: "ready" });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    plansRegister: null,
    plansStatus: "idle",
    loadPlans: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend ; l'écran relance quand ils arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "plans:view")) {
        set({ plansRegister: null, plansStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().plansRegister === null) set({ plansStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getPlans();
          if (avant !== gestes) return;
          if (res.data) set({ plansRegister: res.data, plansStatus: "ready" });
          else if (res.response.status === 403) set({ plansRegister: null, plansStatus: "denied" });
          // Serveur muet : le dernier registre lu reste affiché.
          else set((s) => ({ plansStatus: s.plansRegister ? "ready" : "error" }));
        } catch {
          set((s) => ({ plansStatus: s.plansRegister ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadPlans();
        }
      });
      return enCours;
    },
    createPlan: (body) => apply(() => api.createPlan(body)),
    editPlan: (id, body) => apply(() => api.editPlan(id, body)),
    setPlanStatus: (id, status) => apply(() => api.setPlanStatus(id, status)),
    setPlanActivation: (id, active, incidentId) => apply(() => api.setPlanActivation(id, active, incidentId)),
    setPlanActionDone: (id, actionId, done) => apply(() => api.setPlanActionDone(id, actionId, done)),
    deletePlan: (id) => apply(() => api.deletePlan(id)),
  };
};
