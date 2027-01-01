// ============================================================================
// lib/store/slices/ics.ts — formulaires ICS tenus par le serveur (ADR 0022)
//
// Tranche du magasin Zustand. Le serveur garde les formulaires ; chaque geste
// (ouvrir, rédiger, soumettre, approuver, renvoyer, rouvrir, retirer) renvoie
// les formulaires que le compte voit, qui remplacent ceux du magasin. Les
// autres postes l'apprennent par le flux temps réel (`ics`), qui relance
// `loadIcs`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { IcsContentBody, NewIcsFormBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { detailOf } from "@/lib/store/slices/command";
import { createdId, type IcsBoardView, type IcsStatus } from "@/lib/ics";

/** Pourquoi un geste n'a pas abouti. */
export type IcsFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type IcsResult = { ok: true } | { ok: false; reason: IcsFailure; /** La phrase du serveur, dans la langue de l'écran. */ detail?: string };

export interface IcsSlice {
  /** Les formulaires servis par `/ics` ; `null` tant qu'ils n'ont pas été lus (ou si la lecture est refusée). */
  icsBoard: IcsBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  icsStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit les formulaires — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne les lit pas. */
  loadIcs: () => Promise<void>;
  /** Ouvre un formulaire ; rend aussi son identifiant, pour l'ouvrir aussitôt. */
  createIcsForm: (body: NewIcsFormBody) => Promise<IcsResult & { id?: string }>;
  /** Modifie la période et des rubriques d'un formulaire. */
  editIcsForm: (id: string, body: IcsContentBody) => Promise<IcsResult>;
  /** Fait changer un formulaire d'état. */
  setIcsStatus: (id: string, status: IcsStatus, note?: string) => Promise<IcsResult>;
  /** Retire un formulaire (Super Administrateur). */
  deleteIcsForm: (id: string) => Promise<IcsResult>;
}

function failure(status: number | undefined): IcsFailure {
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

export const createIcsSlice: StateCreator<ArgosState, [], [], IcsSlice> = (set, get) => {
  /** Applique la réponse d'un geste : les formulaires rendus remplacent les précédents. */
  const apply = async (call: () => Promise<{ data?: IcsBoardView; error?: unknown; response: Response }>): Promise<IcsResult> => {
    try {
      const res = await call();
      if (!res.data) {
        // Formulaire retiré, ou changé d'état, sur un autre poste : on relit.
        if (res.response.status === 404 || res.response.status === 409) void get().loadIcs();
        const detail = detailOf(res.error);
        return { ok: false, reason: failure(res.response.status), ...(detail ? { detail } : {}) };
      }
      gestes += 1;
      set({ icsBoard: res.data, icsStatus: "ready" });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    icsBoard: null,
    icsStatus: "idle",
    loadIcs: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend ; l'écran relance quand ils arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "ics:view")) {
        set({ icsBoard: null, icsStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().icsBoard === null) set({ icsStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getIcs();
          if (avant !== gestes) return;
          if (res.data) set({ icsBoard: res.data, icsStatus: "ready" });
          else if (res.response.status === 403) set({ icsBoard: null, icsStatus: "denied" });
          // Serveur muet : les derniers formulaires lus restent affichés.
          else set((s) => ({ icsStatus: s.icsBoard ? "ready" : "error" }));
        } catch {
          set((s) => ({ icsStatus: s.icsBoard ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadIcs();
        }
      });
      return enCours;
    },
    createIcsForm: async (body) => {
      const before = get().icsBoard?.forms ?? [];
      const r = await apply(() => api.createIcsForm(body));
      if (!r.ok) return r;
      return { ok: true, id: createdId(before, get().icsBoard?.forms ?? []) ?? undefined };
    },
    editIcsForm: (id, body) => apply(() => api.editIcsForm(id, body)),
    setIcsStatus: (id, status, note) => apply(() => api.setIcsStatus(id, status, note)),
    deleteIcsForm: (id) => apply(() => api.deleteIcsForm(id)),
  };
};
