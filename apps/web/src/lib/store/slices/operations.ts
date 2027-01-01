// ============================================================================
// lib/store/slices/operations.ts — l'opération suivie dans la section (ADR 0089)
//
// Un compte travaille sur UNE opération : choisie une fois, elle vaut pour la
// répartition, le triage, les rapports, les communiqués, la carte. Le choix vit
// le temps de l'onglet.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";

const KEY = "argos-operation";
const kept = (): string | null => (typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(KEY));

export interface OperationsSlice {
  followedId: string | null;
  follow: (incidentId: string | null) => void;
}

export const createOperationsSlice: StateCreator<ArgosState, [], [], OperationsSlice> = (set) => ({
  followedId: kept(),
  follow: (incidentId) => {
    if (incidentId) sessionStorage.setItem(KEY, incidentId);
    else sessionStorage.removeItem(KEY);
    set({ followedId: incidentId });
  },
});
