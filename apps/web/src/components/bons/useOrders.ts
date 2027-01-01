"use client";

import { useMemo } from "react";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { useArgos } from "@/lib/store";
import { useReading, type Reading } from "@/lib/useReading";
import { byDeadline, type WorkOrder } from "@/lib/workorders";

/** Les bons que ce compte suit, ou ceux d'une unité ou d'une opération : relus à chaque pas, les plus pressés d'abord. */
export function useOrders({ unitId, incidentId }: { unitId?: string; incidentId?: string } = {}): Reading<WorkOrder[]> {
  const turn = useArgos((s) => s.ordersTurn);
  // La fiche d'une unité s'ouvre aussi à qui ne lit pas les bons : la question n'est alors pas posée.
  const reads = useReadsOrders();
  const reading = useReading<WorkOrder[]>(
    `${reads}|${unitId ?? ""}|${incidentId ?? ""}`,
    () => (reads ? api.getOrders({ ...(unitId ? { unitId } : {}), ...(incidentId ? { incidentId } : {}) }) : Promise.resolve({ response: new Response(null, { status: 403 }) })),
    turn,
  );
  const data = useMemo(() => reading.data && [...reading.data].sort(byDeadline), [reading.data]);
  return { ...reading, data };
}

export function useReadsOrders(): boolean {
  return useArgos((s) => s.permissions !== null && mayRead(s.permissions, "workorders:view"));
}
