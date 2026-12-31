import type { Tone } from "@/components/ui/Pill";
import type { Sitrep } from "@/lib/sitreps";
import type { Signal } from "@/components/console";

export const STATE_TONE: Record<Sitrep["state"], Tone> = { nominal: "green", strained: "amber", overwhelmed: "red" };
export const STATE_SIGNAL: Record<Sitrep["state"], Signal> = { nominal: "ok", strained: "warn", overwhelmed: "crit" };
