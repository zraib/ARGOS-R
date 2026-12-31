import type { Tone } from "@/components/ui/Pill";
import type { NeedOutcome, Urgency } from "@/lib/data/dispatch";

export const URGENCY_TONE: Record<Urgency, Tone> = { urgent: "red", high: "amber", medium: "blue" };
export const URGENCY_SIGNAL = { urgent: "crit", high: "warn", medium: "info" } as const;
export const OUTCOME_TONE: Record<NeedOutcome, Tone> = { open: "amber", served: "green", settled: "green", refused: "red", withdrawn: "gray" };
