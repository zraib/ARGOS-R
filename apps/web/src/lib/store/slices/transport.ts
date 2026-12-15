// ============================================================================
// lib/store/slices/transport.ts — les mouvements de transport tenus par le serveur (ADR 0028)
//
// Tranche du magasin Zustand. Le serveur garde les mouvements et calcule, à
// chaque lecture, leur avancement et leur position du moment ; chaque geste
// (inscrire, modifier, départ, point de situation, arrivée, annulation) rend
// les mouvements que le compte voit, qui remplacent ceux du magasin. La liste
// `movements` (carte, assistant) suit le même tableau. Les autres postes
// l'apprennent par le flux temps réel (`transport`), qui relance `loadTransport`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { NewTransportBody, TransportChangeBody, TransportReportBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { createdMovementId, type TransportBoardView } from "@/lib/transport";

/** Pourquoi un geste n'a pas abouti. */
export type TransportFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type TransportResult = { ok: true } | { ok: false; reason: TransportFailure; message?: string };

export interface TransportSlice {
  /** Les mouvements servis par `/transport/movements` ; `null` tant qu'ils n'ont pas été lus (ou si la lecture est refusée). */
  transportBoard: TransportBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  transportStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit les mouvements — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne les lit pas. */
  loadTransport: () => Promise<void>;
  /** Inscrit un mouvement (prévu, ou parti à l'instant) ; rend aussi son identifiant. */
  createTransport: (body: NewTransportBody) => Promise<TransportResult & { id?: string }>;
  updateTransport: (id: string, body: TransportChangeBody) => Promise<TransportResult>;
  departTransport: (id: string) => Promise<TransportResult>;
  reportTransport: (id: string, body: TransportReportBody) => Promise<TransportResult>;
  arriveTransport: (id: string) => Promise<TransportResult>;
  cancelTransport: (id: string, reason: string) => Promise<TransportResult>;
}

function failure(status: number | undefined): TransportFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/** Le message du serveur, quand il en donne un (« Le mouvement TR-3 n'est pas en route. »). */
function messageOf(error: unknown): string | undefined {
  const m = (error as { message?: unknown } | undefined)?.message;
  if (Array.isArray(m)) return m.join(" · ");
  return typeof m === "string" && m.trim() ? m : undefined;
}

/** Une lecture à la fois ; une demande faite pendant une lecture en relance une à la fin. */
let enCours: Promise<void> | null = null;
let encore = false;
/** Compte les gestes aboutis : une lecture partie avant un geste et revenue après lui est ignorée. */
let gestes = 0;

export const createTransportSlice: StateCreator<ArgosState, [], [], TransportSlice> = (set, get) => {
  /** Le tableau rendu remplace le précédent ; la liste de la carte et de l'assistant le suit. */
  const keep = (board: TransportBoardView) => set({ transportBoard: board, transportStatus: "ready", movements: board.movements });

  const apply = async (call: () => Promise<{ data?: TransportBoardView; error?: unknown; response: Response }>): Promise<TransportResult> => {
    try {
      const res = await call();
      if (!res.data) {
        // Mouvement parti, arrivé ou annulé sur un autre poste : on relit.
        if (res.response.status === 404 || res.response.status === 409) void get().loadTransport();
        return { ok: false, reason: failure(res.response.status), message: messageOf(res.error) };
      }
      gestes += 1;
      keep(res.data);
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    transportBoard: null,
    transportStatus: "idle",
    loadTransport: () => {
      const permissions = get().permissions;
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "dispatch:view")) {
        set({ transportBoard: null, transportStatus: "denied", movements: [] });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().transportBoard === null) set({ transportStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getTransportMovements();
          if (avant !== gestes) return;
          if (res.data) keep(res.data);
          else if (res.response.status === 403) set({ transportBoard: null, transportStatus: "denied", movements: [] });
          // Serveur muet : les derniers mouvements lus restent affichés.
          else set((s) => ({ transportStatus: s.transportBoard ? "ready" : "error" }));
        } catch {
          set((s) => ({ transportStatus: s.transportBoard ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadTransport();
        }
      });
      return enCours;
    },
    createTransport: async (body) => {
      const before = get().transportBoard?.movements ?? [];
      const r = await apply(() => api.createTransportMovement(body));
      if (!r.ok) return r;
      return { ok: true, id: createdMovementId(before, get().transportBoard?.movements ?? []) ?? undefined };
    },
    updateTransport: (id, body) => apply(() => api.updateTransportMovement(id, body)),
    departTransport: (id) => apply(() => api.departTransportMovement(id)),
    reportTransport: (id, body) => apply(() => api.reportTransportMovement(id, body)),
    arriveTransport: (id) => apply(() => api.arriveTransportMovement(id)),
    cancelTransport: (id, reason) => apply(() => api.cancelTransportMovement(id, reason)),
  };
};
