"use client";

import { api } from "@/lib/api";
import type { LogbookView } from "@/lib/logbook";
import { useArgos } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";
import { useReading, type Reading } from "@/lib/useReading";

/** La main courante d'une opération, relue à chaque ligne inscrite ; fermée à qui ne la lit pas. */
export function useLogbook(incidentId: string): Reading<LogbookView> & { reads: boolean } {
  const reads = useCan("logbook:view");
  const turn = useArgos((s) => s.logTurn);
  const reading = useReading(incidentId, (id) => api.getLogbook(id), turn, reads);
  return { ...reading, reads };
}
