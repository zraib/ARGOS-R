// ============================================================================
// lib/store/slices/inventory.ts — le journal des mouvements de stock tenu par le serveur (ADR 0025)
//
// Tranche du magasin Zustand. Le serveur garde le journal et les stocks ;
// inscrire un mouvement renvoie le journal, qui remplace celui du magasin, et
// le catalogue est relu pour les stocks. Les autres postes l'apprennent par
// le flux temps réel (`inventory`), qui relance `loadInventory`.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { NewMovementBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import { recordedId, type InventoryBoardView } from "@/lib/inventory";

/** Pourquoi un geste n'a pas abouti. */
export type InventoryFailure = "denied" | "missing" | "invalid" | "conflict" | "network";
export type InventoryResult = { ok: true; id?: string } | { ok: false; reason: InventoryFailure };

export interface InventorySlice {
  /** Le journal servi par `/inventory/movements` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  inventoryBoard: InventoryBoardView | null;
  /** Où en est la lecture : `denied` quand le serveur la refuse, `error` quand il ne répond pas. */
  inventoryStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Relit le journal — sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadInventory: () => Promise<void>;
  /** Inscrit un mouvement ; rend son identifiant. */
  recordMovement: (body: NewMovementBody) => Promise<InventoryResult>;
}

function failure(status: number | undefined): InventoryFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404) return "missing";
  if (status === 409) return "conflict";
  if (status === 400) return "invalid";
  return "network";
}

/** Une lecture à la fois ; une demande faite pendant une lecture en relance une à la fin. */
let enCours: Promise<void> | null = null;
let encore = false;
/** Une lecture partie AVANT un geste et revenue après lui porte l'état d'avant : elle est ignorée. */
let gestes = 0;

export const createInventorySlice: StateCreator<ArgosState, [], [], InventorySlice> = (set, get) => ({
  inventoryBoard: null,
  inventoryStatus: "idle",
  loadInventory: () => {
    const permissions = get().permissions;
    if (permissions === null) return Promise.resolve();
    if (!mayRead(permissions, "equipment:view")) {
      set({ inventoryBoard: null, inventoryStatus: "denied" });
      return Promise.resolve();
    }
    if (enCours) {
      encore = true;
      return enCours;
    }
    if (get().inventoryBoard === null) set({ inventoryStatus: "loading" });
    const avant = gestes;
    enCours = (async () => {
      try {
        const res = await api.getInventoryMovements();
        if (avant !== gestes) return;
        if (res.data) set({ inventoryBoard: res.data, inventoryStatus: "ready" });
        else if (res.response.status === 403) set({ inventoryBoard: null, inventoryStatus: "denied" });
        // Serveur muet : le dernier journal lu reste affiché.
        else set((s) => ({ inventoryStatus: s.inventoryBoard ? "ready" : "error" }));
      } catch {
        set((s) => ({ inventoryStatus: s.inventoryBoard ? "ready" : "error" }));
      }
    })().finally(() => {
      enCours = null;
      if (encore) {
        encore = false;
        void get().loadInventory();
      }
    });
    return enCours;
  },
  recordMovement: async (body) => {
    const before = get().inventoryBoard?.movements ?? [];
    try {
      const res = await api.recordInventoryMovement(body);
      if (!res.data) {
        // Article retiré ou stock changé sur un autre poste : on relit les deux.
        if (res.response.status === 404 || res.response.status === 409) {
          void get().loadInventory();
          void get().loadDomain();
        }
        return { ok: false, reason: failure(res.response.status) };
      }
      gestes += 1;
      set({ inventoryBoard: res.data, inventoryStatus: "ready" });
      // Les stocks des articles sont ceux du catalogue : on le relit.
      void get().loadDomain();
      return { ok: true, id: recordedId(before, res.data.movements) ?? undefined };
    } catch {
      return { ok: false, reason: "network" };
    }
  },
});
