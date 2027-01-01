import type { Tone } from "@/components/ui/Pill";
import type { NeedStage, Urgency } from "@/lib/data/dispatch";

export const URGENCY_TONE: Record<Urgency, Tone> = { urgent: "red", high: "amber", medium: "blue" };
export const URGENCY_SIGNAL = { urgent: "crit", high: "warn", medium: "info" } as const;
export const STAGE_TONE: Record<NeedStage, Tone> = { open: "amber", waiting: "blue", moving: "blue", arrived: "green", settled: "green", refused: "red", withdrawn: "gray" };
