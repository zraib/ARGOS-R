// ============================================================================
// IRIS — signalements : ce qui a été vu ou rapporté, à confirmer (ADR 0042)
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { Tone } from "@/components/ui/Pill";

type Schemas = components["schemas"];
export type SignalView = Schemas["SignalView"];
export type SignalsBoardView = Schemas["SignalsBoardView"];
export type SignalState = SignalView["state"];
export type SignalSource = SignalView["source"];

export const SIGNAL_SOURCES = ["seen", "told", "partner"] as const satisfies readonly SignalSource[];
export const SIGNAL_LIMITS = { title: 120, desc: 1000, place: 160, note: 400 };

export const SIGNAL_TONE: Record<SignalState, Tone> = { pending: "amber", confirmed: "green", attached: "blue", rejected: "gray" };

/** Les signalements que ce compte peut trancher : en attente, et pas les siens. */
export function toDecide(board: SignalsBoardView | null, matricule: string): SignalView[] {
  if (!board?.canDecide) return [];
  return board.signals.filter((s) => s.state === "pending" && s.by.toLowerCase() !== matricule.toLowerCase());
}
