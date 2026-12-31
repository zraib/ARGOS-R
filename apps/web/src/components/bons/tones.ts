// ============================================================================
// IRIS — bons de travail : la teinte d'une priorité, d'une étape
// ============================================================================

import type { Signal } from "@/components/console";
import type { Tone } from "@/components/ui/Pill";
import type { OrderPriority, OrderStatus } from "@/lib/workorders";

export const PRIORITY_TONE: Record<OrderPriority, Tone> = { urgent: "red", high: "amber", medium: "blue", low: "gray" };
export const PRIORITY_SIGNAL: Record<OrderPriority, Signal> = { urgent: "crit", high: "warn", medium: "info", low: "idle" };

// Une teinte par TEMPS du cycle, pas par étape : ambre tant qu'une décision
// est attendue, bleu quand le bon est en main, vert une fois le travail fait,
// neutre s'il est annulé. Le libellé de l'étape est toujours écrit à côté.
export const STATUS_TONE: Record<OrderStatus, { tone: Tone; dot: string }> = {
  requested: { tone: "amber", dot: "bg-amber-500" },
  approved: { tone: "blue", dot: "bg-blue-500" },
  assigned: { tone: "blue", dot: "bg-blue-500" },
  inprogress: { tone: "blue", dot: "bg-blue-500" },
  done: { tone: "green", dot: "bg-emerald-500" },
  verified: { tone: "green", dot: "bg-emerald-500" },
  cancelled: { tone: "gray", dot: "bg-fg-3" },
};
