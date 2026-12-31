import type { Tone } from "@/components/ui/Pill";
import type { TriageStage } from "@/lib/triage";

/** Teinte de l'étape du parcours : en attente au point, en route, partie. */
export const STAGE_TONE: Record<TriageStage, Tone> = {
  site: "amber",
  evacuating: "blue",
  hospital: "green",
  released: "gray",
  morgue: "gray",
};
