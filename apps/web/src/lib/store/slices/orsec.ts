// ============================================================================
// lib/store/slices/orsec.ts — tableau ORSEC tenu par le serveur (ADR 0018)
//
// Tranche du magasin Zustand. Le serveur garde l'état du plan, l'organigramme,
// la permanence et la main courante ; chaque geste renvoie le tableau entier,
// qui remplace celui du magasin. Les autres postes l'apprennent par le flux
// temps réel (`orsec`), qui relance `loadOrsec`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { OrsecPostBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import type { OrsecBoardView } from "@/lib/orsec";

/** Pourquoi un geste n'a pas abouti. */
export type OrsecFailure = "denied" | "conflict" | "invalid" | "network";
export type OrsecResult = { ok: true } | { ok: false; reason: OrsecFailure };

export interface OrsecSlice {
  /** Le tableau servi par `/orsec` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  orsecBoard: OrsecBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  orsecStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit le tableau — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadOrsec: () => Promise<void>;
  /** Déclenche ou lève le plan. */
  setOrsecActive: (active: boolean) => Promise<OrsecResult>;
  /** Remplace l'organigramme ou la permanence par la liste donnée. */
  saveOrsecPosts: (list: "organisation" | "duty", posts: OrsecPostBody[]) => Promise<OrsecResult>;
  /** Consigne une décision dans la main courante. */
  recordOrsecDecision: (text: string) => Promise<OrsecResult>;
}

function failure(status: number | undefined): OrsecFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/**
 * Une lecture à la fois : le flux temps réel et l'écran peuvent la demander
 * ensemble. Une demande faite pendant une lecture en relance une à la fin :
 * la lecture en cours a pu partir avant le changement qu'on vient d'annoncer.
 */
let enCours: Promise<void> | null = null;
let encore = false;
/**
 * Compte les gestes aboutis. Une lecture partie AVANT un geste peut revenir
 * après lui avec l'état d'avant : elle est alors ignorée, le tableau rendu par
 * le geste étant plus récent.
 */
let gestes = 0;

export const createOrsecSlice: StateCreator<ArgosState, [], [], OrsecSlice> = (set, get) => {
  /** Applique la réponse d'un geste : le tableau rendu remplace le précédent. */
  const apply = async (call: () => Promise<{ data?: OrsecBoardView; response: Response }>): Promise<OrsecResult> => {
    try {
      const res = await call();
      if (!res.data) return { ok: false, reason: failure(res.response.status) };
      gestes += 1;
      set({ orsecBoard: res.data, orsecStatus: "ready" });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    orsecBoard: null,
    orsecStatus: "idle",
    loadOrsec: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend, plutôt qu'une requête que le
      // serveur refuserait à un rôle sans le module. Les écrans relancent la
      // lecture quand les droits arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "orsec:view")) {
        set({ orsecBoard: null, orsecStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().orsecBoard === null) set({ orsecStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getOrsec();
          if (avant !== gestes) return;
          if (res.data) set({ orsecBoard: res.data, orsecStatus: "ready" });
          else if (res.response.status === 403) set({ orsecBoard: null, orsecStatus: "denied" });
          // Serveur muet : le dernier tableau lu reste affiché.
          else set((s) => ({ orsecStatus: s.orsecBoard ? "ready" : "error" }));
        } catch {
          set((s) => ({ orsecStatus: s.orsecBoard ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadOrsec();
        }
      });
      return enCours;
    },
    setOrsecActive: (active) => apply(() => api.setOrsecActivation(active)),
    saveOrsecPosts: (list, posts) =>
      apply(() => (list === "organisation" ? api.setOrsecOrganisation(posts) : api.setOrsecDuty(posts))),
    recordOrsecDecision: (text) => apply(() => api.recordOrsecDecision(text)),
  };
};
