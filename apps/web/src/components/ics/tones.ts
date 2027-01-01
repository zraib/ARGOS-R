// ============================================================================
// IRIS — formulaires ICS : la couleur et le libellé de chaque état
// ============================================================================

import type { Tone } from "@/components/ui/Pill";
import type { IcsStatus } from "@/lib/ics";

export const STATUS: Record<IcsStatus, { tone: Tone; key: "st_draft" | "st_review" | "st_approved" }> = {
  draft: { tone: "gray", key: "st_draft" },
  review: { tone: "amber", key: "st_review" },
  approved: { tone: "green", key: "st_approved" },
};
