// ============================================================================
// lib/store/slices/tracings.ts — périmètres, barrages et itinéraires (ADR 0057)
//
// Le tableau lu du serveur, et le dessin en cours sur la carte. Le dessin vit
// ici, pas dans le panneau : on le retrouve après avoir ouvert un autre outil.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";
import type { TracingDraft, TracingView, TracingsBoardView } from "@/lib/tracings";

export interface TracingsSlice {
  /** Les tracés des opérations que ce compte voit ; `null` tant qu'ils n'ont pas été lus. */
  tracingsBoard: TracingsBoardView | null;
  /** La dernière lecture a échoué, et rien n'est encore affiché. */
  tracingsFailed: boolean;
  loadTracings: () => Promise<void>;
  /** Tracer, modifier, mettre en place, lever : la fiche rendue prend sa place dans la liste. */
  tracingAct: (send: () => Answer<TracingView>) => Promise<CommandResult<TracingView>>;
  /** Effacer un tracé qui n'a jamais été en place. */
  eraseTracing: (id: string) => Promise<CommandResult<unknown>>;
  /** Le dessin en cours sur la carte. */
  tracingDraft: TracingDraft | null;
  setTracingDraft: (next: TracingDraft | null | ((d: TracingDraft | null) => TracingDraft | null)) => void;
  /** L'outil est ouvert : un clic sur la carte ajoute un point au dessin. */
  tracingArmed: boolean;
  setTracingArmed: (on: boolean) => void;
  /** L'opération pour laquelle on ouvre l'outil depuis un autre écran ; la carte la consomme. */
  tracingFor: string | null;
  openTracingTool: (incidentId: string | null) => void;
}

export const createTracingsSlice: StateCreator<ArgosState, [], [], TracingsSlice> = (set, get) => ({
  tracingsBoard: null,
  tracingsFailed: false,
  tracingDraft: null,
  tracingArmed: false,
  tracingFor: null,
  loadTracings: async () => {
    if (!mayRead(get().permissions, "tracings:view")) return set({ tracingsBoard: null });
    const res = await api.getTracings().catch(() => null);
    if (res?.data) set({ tracingsBoard: res.data, tracingsFailed: false });
    else if (res?.response.status === 403) set({ tracingsBoard: null });
    else set({ tracingsFailed: true });
  },
  tracingAct: async (send) => {
    const res = await run(send);
    if (res.ok) {
      set(({ tracingsBoard: b }) => {
        if (!b) return {};
        const known = b.tracings.some((t) => t.id === res.data.id);
        return { tracingsBoard: { ...b, tracings: known ? b.tracings.map((t) => (t.id === res.data.id ? res.data : t)) : [res.data, ...b.tracings] } };
      });
    } else if (res.reason === "conflict" || res.reason === "denied") {
      await get().loadTracings();
    }
    return res;
  },
  eraseTracing: async (id) => {
    // Effacer ne rend pas de fiche : une réponse vide et réussie vaut un oui.
    const res = await run<unknown>(() => api.eraseTracing(id).then((r) => (r.response.ok ? { data: null, response: r.response } : r)));
    if (res.ok) {
      set(({ tracingsBoard: b, selMarker }) => ({
        tracingsBoard: b && { ...b, tracings: b.tracings.filter((t) => t.id !== id) },
        ...(selMarker?.kind === "trace" && selMarker.id === id ? { selMarker: null } : {}),
      }));
    } else if (res.reason === "conflict" || res.reason === "denied") {
      await get().loadTracings();
    }
    return res;
  },
  // Un seul dessin à la fois sur la carte : un tracé commencé met fin au croquis, et l'inverse.
  setTracingDraft: (next) =>
    set((s) => {
      const draft = typeof next === "function" ? next(s.tracingDraft) : next;
      return { tracingDraft: draft, ...(draft ? { sketchDraft: null } : {}) };
    }),
  setTracingArmed: (on) => set({ tracingArmed: on }),
  openTracingTool: (incidentId) => set({ tracingFor: incidentId }),
});
