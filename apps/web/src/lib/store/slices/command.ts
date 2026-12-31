// ============================================================================
// lib/store/slices/command.ts — dispositif militaire, clôture, signalements
// et niveau d'alerte (ADR 0042)
//
// Tranche du magasin Zustand. Les gestes rendent la fiche d'incident entière,
// qui remplace celle du magasin ; les signalements rendent leur tableau. La
// fenêtre ouverte vit ici aussi : la fiche, le registre, la mosaïque et la
// cloche ouvrent la même (`components/command/CommandWindows`).
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { ActivateCommandBody, ConfirmSignalBody, IdentifyNrbcBody, NewSignalBody, TacticalTeamBody } from "@/lib/api-client";
import type { CommandActKind, CommandWindow } from "@/lib/command";
import { mayRead } from "@/lib/permissions";
import type { SignalView, SignalsBoardView } from "@/lib/signals";
import type { Incident } from "@/lib/types";

/** Pourquoi un geste n'a pas abouti ; `detail` est la phrase du serveur, en français. */
export type CommandFailure = "denied" | "conflict" | "invalid" | "network";
export type CommandResult<T = Incident> = { ok: true; data: T } | { ok: false; reason: CommandFailure; detail?: string };

export type Answer<T> = Promise<{ data?: T; error?: unknown; response: Response }>;

export interface CommandSlice {
  commandWindow: CommandWindow | null;
  openCommand: (w: CommandWindow) => void;
  closeCommand: () => void;
  /** Un geste qui ne porte qu'une note : demander, proposer, valider, renvoyer, rouvrir. */
  commandAct: (kind: CommandActKind, incidentId: string, note?: string) => Promise<CommandResult>;
  activateCommand: (incidentId: string, body: ActivateCommandBody) => Promise<CommandResult>;
  installTactical: (incidentId: string, body: TacticalTeamBody) => Promise<CommandResult>;
  /** Dire ce qu'est le danger d'un incident NRBC : la fiche corrigée remplace celle du poste. */
  identifyHazard: (id: string, body: IdentifyNrbcBody) => Promise<CommandResult>;
  /** Les signalements du compte et de son territoire ; `null` tant qu'ils n'ont pas été lus. */
  signalsBoard: SignalsBoardView | null;
  loadSignals: () => Promise<void>;
  sendSignal: (body: NewSignalBody) => Promise<CommandResult<SignalView>>;
  decideSignal: (
    id: string,
    decision: { kind: "confirm"; body: ConfirmSignalBody } | { kind: "attach"; incidentId: string; note?: string } | { kind: "reject"; note: string },
  ) => Promise<CommandResult<SignalView>>;
  changeAlertLevel: (level: 1 | 2 | 3 | 4, reason: string) => Promise<CommandResult<unknown>>;
}

const ACTS: Record<CommandActKind, (id: string, note?: string) => Answer<Incident>> = {
  request: (id, note) => api.requestCommand(id, note),
  end_proposal: (id, note) => api.proposeCommandEnd(id, note),
  end: (id, note) => api.endCommand(id, note),
  closure_proposal: (id, note) => api.proposeClosure(id, note),
  closure_refusal: (id, note) => api.refuseClosure(id, note),
  closure: (id, note) => api.closeIncident(id, note),
  reopening: (id, note) => api.reopenIncident(id, note),
};

function reasonOf(status: number): CommandFailure {
  if (status === 401 || status === 403) return "denied";
  if (status === 404 || status === 409) return "conflict";
  return status >= 400 && status < 500 ? "invalid" : "network";
}

/** La phrase du serveur, quand il en donne une. */
function detailOf(error: unknown): string | undefined {
  const message = (error as { message?: unknown } | undefined)?.message;
  if (typeof message === "string") return message;
  return Array.isArray(message) && typeof message[0] === "string" ? message[0] : undefined;
}

export async function run<T>(call: () => Answer<T>): Promise<CommandResult<T>> {
  try {
    const res = await call();
    if (res.data !== undefined) return { ok: true, data: res.data };
    const detail = detailOf(res.error);
    return { ok: false, reason: reasonOf(res.response.status), ...(detail ? { detail } : {}) };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export const createCommandSlice: StateCreator<ArgosState, [], [], CommandSlice> = (set, get) => {
  /** La fiche rendue remplace celle du magasin, sans attendre l'événement du domaine. */
  const keep = (res: CommandResult): CommandResult => {
    if (res.ok) set((s) => ({ incidents: s.incidents.map((i) => (i.id === res.data.id ? res.data : i)) }));
    return res;
  };
  const keepSignal = (res: CommandResult<SignalView>): CommandResult<SignalView> => {
    if (res.ok) void get().loadSignals();
    return res;
  };
  return {
    commandWindow: null,
    openCommand: (commandWindow) => set({ commandWindow }),
    closeCommand: () => set({ commandWindow: null }),
    commandAct: async (kind, id, note) => keep(await run(() => ACTS[kind](id, note?.trim() || undefined))),
    activateCommand: async (id, body) => keep(await run(() => api.activateCommand(id, body))),
    installTactical: async (id, body) => keep(await run(() => api.installTactical(id, body))),
    identifyHazard: async (id, body) => keep(await run(() => api.identifyNrbc(id, body))),
    signalsBoard: null,
    loadSignals: async () => {
      if (!mayRead(get().permissions, "signals:view")) return set({ signalsBoard: null });
      const res = await api.getSignals().catch(() => null);
      if (res?.data) set({ signalsBoard: res.data });
      else if (res?.response.status === 403) set({ signalsBoard: null });
    },
    sendSignal: async (body) => keepSignal(await run(() => api.sendSignal(body))),
    decideSignal: async (id, d) => {
      const res = keepSignal(
        await run(() =>
          d.kind === "confirm" ? api.confirmSignal(id, d.body) : d.kind === "attach" ? api.attachSignal(id, d.incidentId, d.note) : api.rejectSignal(id, d.note),
        ),
      );
      // L'incident ouvert doit être sous les yeux avant qu'on y mène.
      if (res.ok && d.kind === "confirm") await get().loadDomain({ ai: false });
      return res;
    },
    changeAlertLevel: async (level, reason) => {
      const res = await run(() => api.setAlertLevel(level, reason.trim()));
      if (res.ok) await get().loadPosture();
      return res;
    },
  };
};
