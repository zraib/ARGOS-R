// ============================================================================
// lib/store/slices/sketches.ts — les croquis de la carte (ADR 0088)
//
// Le tableau lu du serveur, le dessin en cours, et ce qu'on garde d'un croquis
// à l'autre (couleur, lecteurs, opération).
// ============================================================================

import type { StateCreator } from "zustand";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import type { SketchDraft, SketchHabits, SketchView, SketchesBoardView } from "@/lib/sketches";
import type { ArgosState } from "@/lib/store";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";

export interface SketchesSlice {
  /** Les croquis que ce compte lit ; `null` tant qu'ils n'ont pas été lus. */
  sketchesBoard: SketchesBoardView | null;
  loadSketches: () => Promise<void>;
  /** Dessiner ou reprendre : la fiche rendue prend sa place dans la liste. */
  sketchAct: (send: () => Answer<SketchView>) => Promise<CommandResult<SketchView>>;
  eraseSketch: (id: string) => Promise<CommandResult<unknown>>;
  /** Le croquis qu'on dessine : un clic sur la carte lui ajoute un point. */
  sketchDraft: SketchDraft | null;
  setSketchDraft: (next: SketchDraft | null | ((d: SketchDraft | null) => SketchDraft | null)) => void;
  sketchHabits: SketchHabits;
}

const FRESH: SketchHabits = { color: "blue", audience: "side", incidentId: "" };

export const createSketchesSlice: StateCreator<ArgosState, [], [], SketchesSlice> = (set, get) => ({
  sketchesBoard: null,
  sketchDraft: null,
  sketchHabits: FRESH,
  loadSketches: async () => {
    if (!mayRead(get().permissions, "sketches:view")) return set({ sketchesBoard: null });
    const res = await api.getSketches().catch(() => null);
    if (res?.data) set({ sketchesBoard: res.data });
    else if (res?.response.status === 403) set({ sketchesBoard: null });
  },
  sketchAct: async (send) => {
    const res = await run(send);
    if (res.ok) {
      const { color, audience, incidentId = "" } = res.data;
      set(({ sketchesBoard: b }) => ({
        sketchHabits: { color, audience, incidentId },
        sketchesBoard: b && { ...b, sketches: b.sketches.some((s) => s.id === res.data.id) ? b.sketches.map((s) => (s.id === res.data.id ? res.data : s)) : [res.data, ...b.sketches] },
      }));
    } else if (res.reason === "conflict" || res.reason === "denied") {
      await get().loadSketches();
    }
    return res;
  },
  eraseSketch: async (id) => {
    const res = await run<unknown>(() => api.eraseSketch(id).then((r) => (r.response.ok ? { data: null, response: r.response } : r)));
    if (res.ok) {
      set(({ sketchesBoard: b, selMarker }) => ({
        sketchesBoard: b && { ...b, sketches: b.sketches.filter((s) => s.id !== id) },
        ...(selMarker?.kind === "sketch" && selMarker.id === id ? { selMarker: null } : {}),
      }));
    } else {
      await get().loadSketches();
    }
    return res;
  },
  setSketchDraft: (next) =>
    set((s) => {
      const draft = typeof next === "function" ? next(s.sketchDraft) : next;
      return { sketchDraft: draft, ...(draft ? { tracingDraft: null } : {}) };
    }),
});
