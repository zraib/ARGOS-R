// ============================================================================
// lib/store/slices/dispatch.ts — la file du répartiteur tenue par le serveur (ADR 0024)
//
// Tranche du magasin Zustand. Le serveur garde les besoins ; chaque geste
// (inscrire, servir, annuler) renvoie les besoins que le compte voit, qui
// remplacent ceux du magasin. Servir un besoin émet un ordre : les
// engagements sont relus aussitôt. Les autres postes l'apprennent par le flux
// temps réel (`dispatch`), qui relance `loadDispatch` ; c'est aussi par lui
// qu'un besoin revient dans la file quand son ordre tombe.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { ConvoyForNeedBody, EntityRequestBody, NewNeedBody, ServeNeedBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { RESPONSIBILITY_OF_ROLE } from "@/lib/roles";
import { createdNeedId, type DispatchBoardView, type EntityRequests } from "@/lib/data/dispatch";

/** Pourquoi un geste n'a pas abouti. */
export type DispatchFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type DispatchResult = { ok: true } | { ok: false; reason: DispatchFailure; message?: string };

export interface DispatchSlice {
  /** La file servie par `/dispatch/needs` ; `null` tant qu'elle n'a pas été lue (ou si la lecture est refusée). */
  dispatchBoard: DispatchBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  dispatchStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit la file — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne la lit pas. */
  loadDispatch: () => Promise<void>;
  /** Inscrit un besoin ; rend aussi son identifiant, pour le choisir aussitôt. */
  createNeed: (body: NewNeedBody) => Promise<DispatchResult & { id?: string }>;
  /** Sert un besoin : le serveur émet l'ordre vers l'unité et sort le besoin de la file. */
  serveNeed: (id: string, body: ServeNeedBody) => Promise<DispatchResult>;
  /** Sert un besoin par un convoi : il est inscrit, et son chargement sort du dépôt (ADR 0094). */
  sendNeedConvoy: (id: string, body: ConvoyForNeedBody) => Promise<DispatchResult>;
  /** Annule un besoin qui attend, motif à l'appui. */
  cancelNeed: (id: string, reason: string) => Promise<DispatchResult>;
  /** Transmet un besoin au niveau au-dessus (ADR 0045). */
  forwardNeed: (id: string) => Promise<DispatchResult>;
  /** Règle un besoin sans engager d'unité, et dit comment. */
  settleNeed: (id: string, note: string) => Promise<DispatchResult>;
  /** Les demandes de l'entité dont le compte est responsable (ADR 0043) ; `null` tant qu'elles n'ont pas été lues. */
  myRequests: EntityRequests | null;
  /** Relit ces demandes — sans requête pour un compte qui n'est responsable de rien. */
  loadMyRequests: () => Promise<void>;
  /** Demande un moyen au nom de l'entité. */
  askRequest: (body: EntityRequestBody) => Promise<DispatchResult>;
  /** Retire une demande qui attend, motif à l'appui. */
  withdrawRequest: (id: string, reason: string) => Promise<DispatchResult>;
  /** Le convoi attendu est arrivé. */
  receiveRequest: (id: string) => Promise<DispatchResult>;
  /** Un hôpital répond à la demande d'un de ses hôpitaux de campagne. */
  forwardRequest: (id: string) => Promise<DispatchResult>;
  settleRequest: (id: string, note: string) => Promise<DispatchResult>;
  refuseRequest: (id: string, reason: string) => Promise<DispatchResult>;
}

function failure(status: number | undefined): DispatchFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/** Le message du serveur, quand il en donne un (« L'unité … est déjà engagée. »). */
function messageOf(error: unknown): string | undefined {
  const m = (error as { message?: unknown } | undefined)?.message;
  return typeof m === "string" && m.trim() ? m : undefined;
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

export const createDispatchSlice: StateCreator<ArgosState, [], [], DispatchSlice> = (set, get) => {
  /** Applique la réponse d'un geste : les besoins rendus remplacent les précédents. */
  const apply = async (call: () => Promise<{ data?: DispatchBoardView; error?: unknown; response: Response }>): Promise<DispatchResult> => {
    try {
      const res = await call();
      if (!res.data) {
        // Besoin servi, annulé ou revenu sur un autre poste : on relit.
        if (res.response.status === 404 || res.response.status === 409) void get().loadDispatch();
        return { ok: false, reason: failure(res.response.status), message: messageOf(res.error) };
      }
      gestes += 1;
      set({ dispatchBoard: res.data, dispatchStatus: "ready" });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  /** Le même sort pour une demande d'entité : la réponse remplace ses demandes. */
  const applyMine = async (call: () => Promise<{ data?: EntityRequests; error?: unknown; response: Response }>): Promise<DispatchResult> => {
    try {
      const res = await call();
      if (!res.data) {
        if (res.response.status === 404 || res.response.status === 409) void get().loadMyRequests();
        return { ok: false, reason: failure(res.response.status), message: messageOf(res.error) };
      }
      set({ myRequests: res.data });
      return { ok: true };
    } catch {
      return { ok: false, reason: "network" };
    }
  };

  return {
    myRequests: null,
    loadMyRequests: async () => {
      if (!RESPONSIBILITY_OF_ROLE[get().role] || !mayRead(get().permissions, "missions:view")) {
        set({ myRequests: null });
        return;
      }
      // Serveur muet : les dernières demandes lues restent affichées.
      const res = await api.getMyRequests().catch(() => null);
      if (res?.data) set({ myRequests: res.data });
    },
    askRequest: (body) => applyMine(() => api.askRequest(body)),
    withdrawRequest: (id, reason) => applyMine(() => api.withdrawRequest(id, reason)),
    receiveRequest: (id) => applyMine(() => api.receiveRequest(id)),
    forwardRequest: (id) => applyMine(() => api.forwardRequest(id)),
    settleRequest: (id, note) => applyMine(() => api.settleRequest(id, note)),
    refuseRequest: (id, reason) => applyMine(() => api.refuseRequest(id, reason)),
    dispatchBoard: null,
    dispatchStatus: "idle",
    loadDispatch: () => {
      const permissions = get().permissions;
      // Droits pas encore lus : on attend ; l'écran relance quand ils arrivent.
      if (permissions === null) return Promise.resolve();
      if (!mayRead(permissions, "dispatch:view")) {
        set({ dispatchBoard: null, dispatchStatus: "denied" });
        return Promise.resolve();
      }
      if (enCours) {
        encore = true;
        return enCours;
      }
      if (get().dispatchBoard === null) set({ dispatchStatus: "loading" });
      const avant = gestes;
      enCours = (async () => {
        try {
          const res = await api.getDispatchNeeds();
          if (avant !== gestes) return;
          if (res.data) set({ dispatchBoard: res.data, dispatchStatus: "ready" });
          else if (res.response.status === 403) set({ dispatchBoard: null, dispatchStatus: "denied" });
          // Serveur muet : les derniers besoins lus restent affichés.
          else set((s) => ({ dispatchStatus: s.dispatchBoard ? "ready" : "error" }));
        } catch {
          set((s) => ({ dispatchStatus: s.dispatchBoard ? "ready" : "error" }));
        }
      })().finally(() => {
        enCours = null;
        if (encore) {
          encore = false;
          void get().loadDispatch();
        }
      });
      return enCours;
    },
    createNeed: async (body) => {
      const before = get().dispatchBoard?.needs ?? [];
      const r = await apply(() => api.createDispatchNeed(body));
      if (!r.ok) return r;
      return { ok: true, id: createdNeedId(before, get().dispatchBoard?.needs ?? []) ?? undefined };
    },
    serveNeed: async (id, body) => {
      const r = await apply(() => api.serveDispatchNeed(id, body));
      // L'ordre émis par le serveur est un engagement : on le relit tout de suite.
      if (r.ok) {
        await get().loadMissions();
        void get().loadDomain();
      }
      return r;
    },
    sendNeedConvoy: async (id, body) => {
      const r = await apply(() => api.sendNeedConvoy(id, body));
      if (r.ok) {
        get().refreshDirectories();
        await get().loadTransport();
      }
      return r;
    },
    forwardNeed: (id) => apply(() => api.forwardDispatchNeed(id)),
    settleNeed: (id, note) => apply(() => api.settleDispatchNeed(id, note)),
    cancelNeed: (id, reason) => apply(() => api.cancelDispatchNeed(id, reason)),
  };
};
