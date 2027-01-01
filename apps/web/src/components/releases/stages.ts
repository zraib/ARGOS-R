import type { Tone } from "@/components/ui/Pill";
import type { ReleaseStage } from "@/lib/releases";

/** Une étape a la même couleur dans la liste et la fiche. */
export const STAGE_TONE: Record<ReleaseStage, Tone> = { draft: "gray", check: "blue", approval: "amber", approved: "orange", out: "green", dropped: "gray" };
