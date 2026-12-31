import type { Signal } from "@/components/console";
import type { Tone } from "@/components/ui/Pill";
import type { RequestStage } from "@/lib/families";

/** En recherche, à rappeler, fermée : la même couleur dans le bandeau, la liste et la fiche. */
export const STAGE_SIGNAL: Record<RequestStage, Signal> = { searching: "info", located: "warn", closed: "idle" };
export const STAGE_TONE: Record<RequestStage, Tone> = { searching: "blue", located: "amber", closed: "gray" };
