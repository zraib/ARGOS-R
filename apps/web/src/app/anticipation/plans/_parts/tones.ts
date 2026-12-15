import type { Tone } from "@/components/ui/Pill";
import type { PlanStatus } from "@/lib/plans";

/** Teinte et libellé (dictionnaire des modules) d'un état de plan. */
export const STATUS: Record<PlanStatus, { tone: Tone; key: "st_active" | "st_draft" | "st_review" | "st_expired" }> = {
  active: { tone: "green", key: "st_active" },
  review: { tone: "amber", key: "st_review" },
  draft: { tone: "gray", key: "st_draft" },
  expired: { tone: "red", key: "st_expired" },
};

/**
 * Le libellé du bouton qui fait passer un plan de `from` à `to` : le même
 * état d'arrivée se dit autrement selon d'où l'on part (« Renvoyer en
 * brouillon » depuis la révision, « Remettre à l'étude » depuis l'expiration).
 */
export function transitionKey(
  from: PlanStatus,
  to: PlanStatus,
): "go_review" | "go_active" | "back_draft" | "open_review" | "go_expired" | "rework" {
  if (to === "active") return "go_active";
  if (to === "expired") return "go_expired";
  if (to === "review") return from === "active" ? "open_review" : "go_review";
  return from === "expired" ? "rework" : "back_draft";
}
