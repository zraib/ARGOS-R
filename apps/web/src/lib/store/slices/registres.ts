// ============================================================================
// lib/store/slices/registres.ts — recherches du personnel et des moyens,
// registre des engagements (ADR 0032)
//
// Tranche du magasin Zustand. Chaque écran demande ce qu'il montre
// (`loadPeople`, `loadMeans`, `loadEngagements`) ; une fois lue, une liste
// se relit d'elle-même sur le flux temps réel (`engagements`, `roster`,
// `inventory`). Engager ou libérer renvoie le registre, et relit les
// recherches déjà ouvertes et la fiche d'entité ouverte : la même personne ne
// paraît pas libre ici et engagée là.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import type { AssignBody, EngagementsBoardView, MeansDirectoryView, PeopleDirectoryView, ReleaseBody } from "@/lib/registres";
import { failureOf, messageOf, type RosterResult, type RosterStatus } from "@/lib/store/slices/roster";

export type EngagementResult = RosterResult & { board?: EngagementsBoardView };

export interface RegistresSlice {
  peopleDir: PeopleDirectoryView | null;
  peopleStatus: RosterStatus;
  meansDir: MeansDirectoryView | null;
  meansStatus: RosterStatus;
  engagementsBoard: EngagementsBoardView | null;
  boardStatus: RosterStatus;
  /** La recherche du personnel (`personnel:view`). */
  loadPeople: () => Promise<void>;
  /** La recherche des moyens (`equipment:view`). */
  loadMeans: () => Promise<void>;
  /** Le registre des engagements (`assignments:view`). */
  loadEngagements: () => Promise<void>;
  /** Relit ce qui est déjà ouvert (après un geste ou un événement). */
  refreshDirectories: () => void;
  /** Engage un lot, tout ou rien ; un refus porte le motif du serveur. */
  assignResources: (body: AssignBody) => Promise<EngagementResult>;
  /** Libère des engagements, tout ou rien. */
  releaseEngagements: (body: ReleaseBody) => Promise<EngagementResult>;
}

type Res<T> = { data?: T; error?: unknown; response: { status: number } };

/** Une lecture revenue après une plus récente est ignorée. */
const tours = { people: 0, means: 0, board: 0 };

export const createRegistresSlice: StateCreator<ArgosState, [], [], RegistresSlice> = (set, get) => {
  async function lire<T>(
    which: keyof typeof tours,
    permission: string,
    call: () => Promise<Res<T>>,
    apply: (view: T | null, status: RosterStatus) => void,
    current: () => T | null,
  ): Promise<void> {
    const permissions = get().permissions;
    if (permissions === null) return;
    if (!mayRead(permissions, permission)) {
      apply(null, "denied");
      return;
    }
    const mien = ++tours[which];
    if (current() === null) apply(null, "loading");
    try {
      const res = await call();
      if (mien !== tours[which]) return;
      if (res.data) apply(res.data, "ready");
      else if (res.response.status === 403) apply(null, "denied");
      else apply(current(), current() ? "ready" : "error");
    } catch {
      if (mien !== tours[which]) return;
      apply(current(), current() ? "ready" : "error");
    }
  }

  async function geste(call: () => Promise<Res<EngagementsBoardView>>): Promise<EngagementResult> {
    try {
      const res = await call();
      if (!res.data) {
        if (res.response.status === 404 || res.response.status === 409) get().refreshDirectories();
        return { ok: false, reason: failureOf(res.response.status), message: messageOf(res.error) };
      }
      tours.board += 1;
      set({ engagementsBoard: res.data, boardStatus: "ready" });
      get().refreshDirectories();
      if (get().rosterHolder) void get().loadRoster();
      return { ok: true, board: res.data };
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  return {
    peopleDir: null,
    peopleStatus: "idle",
    meansDir: null,
    meansStatus: "idle",
    engagementsBoard: null,
    boardStatus: "idle",
    loadPeople: () =>
      lire("people", "personnel:view", () => api.getPeopleDirectory(), (v, s) => set({ peopleDir: v, peopleStatus: s }), () => get().peopleDir),
    loadMeans: () =>
      lire("means", "equipment:view", () => api.getMeansDirectory(), (v, s) => set({ meansDir: v, meansStatus: s }), () => get().meansDir),
    loadEngagements: () =>
      lire("board", "assignments:view", () => api.getEngagements(), (v, s) => set({ engagementsBoard: v, boardStatus: s }), () => get().engagementsBoard),
    refreshDirectories: () => {
      const s = get();
      if (s.peopleStatus !== "idle" && s.peopleStatus !== "denied") void s.loadPeople();
      if (s.meansStatus !== "idle" && s.meansStatus !== "denied") void s.loadMeans();
      if (s.boardStatus !== "idle" && s.boardStatus !== "denied") void s.loadEngagements();
    },
    assignResources: (body) => geste(() => api.assignResources(body)),
    releaseEngagements: (body) => geste(() => api.releaseEngagements(body)),
  };
};
