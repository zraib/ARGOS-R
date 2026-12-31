// ============================================================================
// IRIS — bons de travail : la teinte et le libellé d'une priorité, d'une étape
// ============================================================================

import type { Tone } from "@/components/ui/Pill";
import type { OrderPriority, OrderStatus } from "@/lib/workorders";

type PriorityKey = "pr_low" | "pr_medium" | "pr_high" | "pr_urgent";
export const PRIORITY: Record<OrderPriority, { tone: Tone; key: PriorityKey }> = {
  urgent: { tone: "red", key: "pr_urgent" },
  high: { tone: "amber", key: "pr_high" },
  medium: { tone: "blue", key: "pr_medium" },
  low: { tone: "gray", key: "pr_low" },
};

type StatusKey = "st_requested" | "st_approved" | "st_assigned" | "st_inprogress" | "st_done" | "st_verified" | "st_cancelled";
// Une teinte par TEMPS du cycle, pas par étape : ambre tant qu'une décision
// est attendue, bleu quand le bon est en main, vert une fois le travail fait,
// neutre s'il est annulé. Le libellé de l'étape est toujours écrit à côté.
export const STATUS: Record<OrderStatus, { tone: Tone; key: StatusKey; dot: string }> = {
  requested: { tone: "amber", key: "st_requested", dot: "bg-amber-500" },
  approved: { tone: "blue", key: "st_approved", dot: "bg-blue-500" },
  assigned: { tone: "blue", key: "st_assigned", dot: "bg-blue-500" },
  inprogress: { tone: "blue", key: "st_inprogress", dot: "bg-blue-500" },
  done: { tone: "green", key: "st_done", dot: "bg-emerald-500" },
  verified: { tone: "green", key: "st_verified", dot: "bg-emerald-500" },
  cancelled: { tone: "gray", key: "st_cancelled", dot: "bg-fg-3" },
};
