// ============================================================================
// lib/store/slices/briefing.ts — le briefing d'une opération (ADR 0091)
//
// La fenêtre flottante se garde d'un écran à l'autre : on la lit sur la carte
// comme sur une fiche. Les briefings signés se lisent là où on les montre ; ici,
// le tour qui les fait relire, et les gestes.
// ============================================================================

import type { StateCreator } from "zustand";
import type { BriefingView } from "@/lib/briefing";
import type { ArgosState } from "@/lib/store";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";

export interface BriefingSlice {
  /** L'opération dont la fenêtre flottante montre le briefing ; `null` : fermée. */
  briefingFor: string | null;
  openBriefing: (incidentId: string | null) => void;
  /** Avance à chaque briefing signé, donné ou retiré, d'ici ou d'ailleurs. */
  briefTurn: number;
  briefAct: (send: () => Answer<BriefingView>) => Promise<CommandResult<BriefingView>>;
}

export const createBriefingSlice: StateCreator<ArgosState, [], [], BriefingSlice> = (set) => ({
  briefingFor: null,
  openBriefing: (briefingFor) => set({ briefingFor }),
  briefTurn: 0,
  briefAct: async (send) => {
    const res = await run(send);
    if (res.ok || res.reason === "conflict") set((s) => ({ briefTurn: s.briefTurn + 1 }));
    return res;
  },
});
