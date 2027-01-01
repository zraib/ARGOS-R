// ============================================================================
// lib/store/slices/logbook.ts — la main courante d'une opération (ADR 0090)
//
// La fiche ouverte lit la sienne ; ici, le tour qui la fait relire, et les
// gestes, que la carte et le briefing font aussi.
// ============================================================================

import type { StateCreator } from "zustand";
import type { LogEntryView } from "@/lib/logbook";
import type { ArgosState } from "@/lib/store";
import { run, type Answer, type CommandResult } from "@/lib/store/slices/command";

export interface LogbookSlice {
  /** Avance à chaque ligne inscrite, corrigée ou rayée, d'ici ou d'ailleurs. */
  logTurn: number;
  logAct: (send: () => Answer<LogEntryView>) => Promise<CommandResult<LogEntryView>>;
}

export const createLogbookSlice: StateCreator<ArgosState, [], [], LogbookSlice> = (set) => ({
  logTurn: 0,
  logAct: async (send) => {
    const res = await run(send);
    if (res.ok || res.reason === "conflict") set((s) => ({ logTurn: s.logTurn + 1 }));
    return res;
  },
});
