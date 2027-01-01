"use client";

import { api } from "@/lib/api";
import type { BriefingsBoardView } from "@/lib/briefing";
import { useArgos } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";
import { useReading, type Reading } from "@/lib/useReading";

/** Les briefings signés d'une opération, relus à chaque geste ; rien n'est demandé pour un compte qui ne les lit pas. */
export function useBriefings(incidentId: string): Reading<BriefingsBoardView> & { reads: boolean } {
  const reads = useCan("logbook:view");
  const reading = useReading(incidentId, (id) => api.getBriefings(id), useArgos((s) => s.briefTurn), reads);
  return { ...reading, reads };
}
