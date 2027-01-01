// ============================================================================
// lib/store/slices/anticipation.ts — tableau de vigilance tenu par le serveur (ADR 0083)
//
// Tranche du magasin Zustand. Le tableau sert la Veille, l'accueil et le
// Copilot : il est lu une fois pour tous. Les écrans de détail (prévision d'une
// région, séisme) lisent leur propre réponse et se relisent quand `watchTurn`
// avance.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import type { WatchView } from "@/lib/anticipation/vigilance";

export interface AnticipationSlice {
  /** Le tableau servi par `/anticipation/watch` ; `null` tant qu'il n'a pas été lu (ou si la lecture est refusée). */
  watch: WatchView | null;
  watchStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Avance quand la vigie a noté un changement, ou qu'un plan a changé : les écrans ouverts se relisent. */
  watchTurn: number;
  /** Relit le tableau : sans requête tant que les droits sont inconnus, ni pour un rôle qui ne le lit pas. */
  loadWatch: () => Promise<void>;
  /** Relit le tableau et prévient les écrans de détail ouverts. */
  refreshWatch: () => void;
}

/** Une lecture à la fois ; une demande faite pendant une lecture en relance une à la fin. */
let enCours: Promise<void> | null = null;
let encore = false;

export const createAnticipationSlice: StateCreator<ArgosState, [], [], AnticipationSlice> = (set, get) => ({
  watch: null,
  watchStatus: "idle",
  watchTurn: 0,
  loadWatch: () => {
    const permissions = get().permissions;
    if (permissions === null) return Promise.resolve();
    if (!mayRead(permissions, "seismic:view")) {
      set({ watch: null, watchStatus: "denied" });
      return Promise.resolve();
    }
    if (enCours) {
      encore = true;
      return enCours;
    }
    if (get().watch === null) set({ watchStatus: "loading" });
    enCours = (async () => {
      const res = await api.getWatch().catch(() => null);
      if (res?.data) set({ watch: res.data, watchStatus: "ready" });
      else if (res?.response.status === 403) set({ watch: null, watchStatus: "denied" });
      // Serveur muet : le dernier tableau lu reste affiché.
      else set((s) => ({ watchStatus: s.watch ? "ready" : "error" }));
    })().finally(() => {
      enCours = null;
      if (encore) {
        encore = false;
        void get().loadWatch();
      }
    });
    return enCours;
  },
  refreshWatch: () => {
    set((s) => ({ watchTurn: s.watchTurn + 1 }));
    void get().loadWatch();
  },
});
