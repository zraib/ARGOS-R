// ============================================================================
// lib/store/slices/points.ts — synthèses au COIA et points de situation aux
// autorités civiles (ADR 0047)
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { PublishPointBody } from "@/lib/api-client";
import { mayRead } from "@/lib/permissions";
import type { PointView, PointsBoardView } from "@/lib/points";
import { run, type CommandResult } from "@/lib/store/slices/command";

export interface PointsSlice {
  /** Les points des opérations que ce compte voit ; `null` tant qu'ils n'ont pas été lus. */
  pointsBoard: PointsBoardView | null;
  /** Augmente à chaque compte rendu publié quelque part : les listes ouvertes se relisent. */
  reportsTurn: number;
  loadPoints: () => Promise<void>;
  publishPoint: (body: PublishPointBody) => Promise<CommandResult<PointView>>;
}

export const createPointsSlice: StateCreator<ArgosState, [], [], PointsSlice> = (set, get) => ({
  pointsBoard: null,
  reportsTurn: 0,
  loadPoints: async () => {
    if (!mayRead(get().permissions, "reports:view")) return set({ pointsBoard: null });
    const res = await api.getPoints().catch(() => null);
    if (res?.data) set({ pointsBoard: res.data });
    else if (res?.response.status === 403) set({ pointsBoard: null });
  },
  publishPoint: async (body) => {
    const res = await run(() => api.publishPoint(body));
    if (res.ok) await get().loadPoints();
    return res;
  },
});
