import type { Tone } from "@/components/ui/Pill";
import type { Urgency } from "@/lib/data/dispatch";
import type { Sitrep } from "@/lib/sitreps";
import type { Signal } from "@/components/console";

export const URGENCY_TONE: Record<Urgency, Tone> = { urgent: "red", high: "amber", medium: "blue" };
export const STATE_TONE: Record<Sitrep["state"], Tone> = { nominal: "green", strained: "amber", overwhelmed: "red" };
export const STATE_SIGNAL: Record<Sitrep["state"], Signal> = { nominal: "ok", strained: "warn", overwhelmed: "crit" };
