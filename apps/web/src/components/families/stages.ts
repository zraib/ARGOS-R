import type { Tone } from "@/components/ui/Pill";
import type { RequestStage } from "@/lib/families";

/** En recherche, à rappeler, fermée : la même couleur dans la liste et la fiche. */
export const STAGE_TONE: Record<RequestStage, Tone> = { searching: "blue", located: "amber", closed: "gray" };
