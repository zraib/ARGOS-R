"use client";

import { useMemo } from "react";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { useArgos } from "@/lib/store";
import { useReading, type Reading } from "@/lib/useReading";
import { byDeadline, type WorkOrder } from "@/lib/workorders";

/** Les bons que ce compte suit, ou ceux d'une unité : relus à chaque pas, les plus pressés d'abord. */
export function useOrders(unitId?: string): Reading<WorkOrder[]> {
  const turn = useArgos((s) => s.ordersTurn);
  const reading = useReading<WorkOrder[]>(unitId ?? "", (id) => api.getOrders(id ? { unitId: id } : {}), turn);
  const data = useMemo(() => reading.data && [...reading.data].sort(byDeadline), [reading.data]);
  return { ...reading, data };
}

export function useReadsOrders(): boolean {
  return useArgos((s) => s.permissions !== null && mayRead(s.permissions, "workorders:view"));
}
