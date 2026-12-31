"use client";

// ============================================================================
// IRIS — les pièces d'un bon de travail, les mêmes au registre et dans la
// fiche d'une unité
// ============================================================================

import { PRIORITY_TONE, STATUS_TONE } from "@/components/bons/tones";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { useFormat } from "@/lib/i18n/useFormat";
import { FLUX_ICONS } from "@/lib/icons";
import { useResponsibility } from "@/lib/responsibility";
import { useModules } from "@/lib/store";
import { deadlineOf, isLate, type OrderDesk, type WorkOrder } from "@/lib/workorders";

/** Un responsable agit pour son unité ; les autres comptes, pour la logistique. */
export function useOrderDesk(): { desk: OrderDesk; unitId: string | null } {
  const { kind, entityId } = useResponsibility();
  return kind ? { desk: "unit", unitId: entityId } : { desk: "logistics", unitId: null };
}

/** L'échéance dans la langue de l'écran ; un texte d'avant, tel qu'il a été écrit. */
export function useDue(): (sla: string) => string {
  const { when } = useFormat();
  return (sla) => (deadlineOf(sla) === null ? sla : when(sla));
}

/** L'échéance, en rouge et en toutes lettres quand l'heure est passée. */
export function OrderDue({ order }: { order: WorkOrder }) {
  const b = useModules().bons;
  const due = useDue();
  const late = isLate(order);
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${late ? "font-semibold text-red-700 dark:text-danger-400" : ""}`}>
      <Icon path={FLUX_ICONS.clock} size={11} className="shrink-0" />
      {late && <span>{b.late} ·</span>}
      <bdi>{due(order.sla)}</bdi>
    </span>
  );
}

export function StatusPill({ order, size }: { order: WorkOrder; size?: "sm" }) {
  return <Pill tone={STATUS_TONE[order.status].tone} label={useModules().bons.status[order.status]} size={size} />;
}

export function PriorityPill({ order, size }: { order: Pick<WorkOrder, "priority">; size?: "sm" }) {
  return <Pill tone={PRIORITY_TONE[order.priority]} label={useModules().bons.priority[order.priority]} size={size} />;
}

/** Un bon dans une liste : la carte entière ouvre sa fiche. `status` et `unit` se disent là où rien d'autre ne les dit. */
export function OrderCard({ order, onOpen, status = false, unit = true }: { order: WorkOrder; onOpen: () => void; status?: boolean; unit?: boolean }) {
  const b = useModules().bons;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`carte flex w-full flex-col gap-2 p-3 text-start transition-[border-color,box-shadow] duration-150 hover:shadow-raised ${isLate(order) ? "border-danger-500/50 hover:border-danger-500" : "hover:border-line-strong"}`}
    >
      <span className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <bdi className="min-w-0 truncate font-mono text-[11px] text-fg-3">{order.id}</bdi>
        <span className="flex shrink-0 items-center gap-1.5">
          {status && <StatusPill order={order} size="sm" />}
          <PriorityPill order={order} size="sm" />
        </span>
      </span>
      <span dir="auto" className="block break-words text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{order.subject}</span>
      {unit && <span dir="auto" className="block min-w-0 break-words text-xs text-fg-2 [text-align:match-parent]">{order.unit}</span>}
      <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-fg-3">
        <bdi className="min-w-0 truncate">{order.assignee || b.unassigned}</bdi>
        <OrderDue order={order} />
      </span>
    </button>
  );
}
