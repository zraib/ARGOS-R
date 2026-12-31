"use client";

import { api } from "@/lib/api";
import type { CareChain } from "@/lib/care-chain";
import { useArgos } from "@/lib/store";
import { useReading } from "@/lib/useReading";

/** La chaîne d'une opération, relue quand une victime, un lit, une unité ou une place change. */
export function useCareChain(incidentId: string): { chain: CareChain | null; failed: boolean; retry: () => void } {
  const { data, status, retry } = useReading<CareChain>(incidentId, (id) => api.getCareChain(id), useArgos((s) => s.careTurn));
  return { chain: data, failed: !data && (status === "error" || status === "denied"), retry };
}
