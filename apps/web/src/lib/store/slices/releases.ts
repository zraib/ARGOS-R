// ============================================================================
// lib/store/slices/releases.ts — les communiqués de presse (ADR 0055)
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import type { ReleaseView, ReleasesBoardView } from "@/lib/releases";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";

export interface ReleasesSlice {
  /** Les communiqués des opérations que ce compte voit ; `null` tant qu'ils n'ont pas été lus. */
  releasesBoard: ReleasesBoardView | null;
  /** La dernière lecture a échoué, et rien n'est encore affiché. */
  releasesFailed: boolean;
  loadReleases: () => Promise<void>;
  /** Un geste du circuit : la fiche qu'il rend prend sa place dans la liste. */
  releaseAct: (send: () => Answer<ReleaseView>) => Promise<CommandResult<ReleaseView>>;
}

export const createReleasesSlice: StateCreator<ArgosState, [], [], ReleasesSlice> = (set, get) => ({
  releasesBoard: null,
  releasesFailed: false,
  loadReleases: async () => {
    if (!mayRead(get().permissions, "releases:view")) return set({ releasesBoard: null });
    const res = await api.getReleases().catch(() => null);
    if (res?.data) set({ releasesBoard: res.data, releasesFailed: false });
    else if (res?.response.status === 403) set({ releasesBoard: null });
    else set({ releasesFailed: true });
  },
  releaseAct: async (send) => {
    const res = await run(send);
    if (res.ok) {
      set(({ releasesBoard: b }) => {
        if (!b) return {};
        const known = b.releases.some((r) => r.id === res.data.id);
        return { releasesBoard: { ...b, releases: known ? b.releases.map((r) => (r.id === res.data.id ? res.data : r)) : [res.data, ...b.releases] } };
      });
    } else if (res.reason === "conflict" || res.reason === "denied") {
      // Quelqu'un l'a fait avancer entre-temps : on montre où il en est.
      await get().loadReleases();
    }
    return res;
  },
});
