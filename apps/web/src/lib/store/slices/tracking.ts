// ============================================================================
// lib/store/slices/tracking.ts — les moyens suivis au sol, pour la carte (ADR 0067)
//
// La liste servie par `/tracking/trackers`, celle que le compte a le droit de
// lire. L'écran de gestion lit la sienne, archives comprises.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import type { Tracker } from "@/lib/tracking/tracker";

export interface TrackingSlice {
  trackers: Tracker[];
  loadTrackers: () => Promise<void>;
}

export const createTrackingSlice: StateCreator<ArgosState, [], [], TrackingSlice> = (set) => ({
  trackers: [],
  loadTrackers: async () => {
    if (!mayRead(await loadMyPermissions(), "tracking:view")) return set({ trackers: [] });
    // Une lecture manquée garde les dernières positions : leur âge est écrit sur chacune.
    const res = await api.getTrackers().catch(() => null);
    if (res?.data) set({ trackers: res.data });
  },
});
