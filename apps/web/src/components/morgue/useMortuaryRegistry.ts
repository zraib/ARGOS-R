"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useArgos } from "@/lib/store";
import type { MortuaryRecord } from "@/lib/types";

/** Le registre des corps que ce compte lit : les places prises de chaque morgue, et les corps partis d'ici. */
export function useMortuaryRegistry(): { records: readonly MortuaryRecord[]; reload: () => Promise<void> } {
  const [records, setRecords] = useState<readonly MortuaryRecord[]>([]);
  // Une réception, une morgue ouverte ou repliée ailleurs : le réseau change, le registre se relit.
  const morgues = useArgos((s) => s.morgues);
  const some = morgues.length > 0;
  const reload = useCallback(async () => {
    if (!some) return;
    const res = await api.getMortuaryRegistry().catch(() => null);
    if (Array.isArray(res?.data)) setRecords(res.data);
  }, [some]);
  useEffect(() => {
    void reload();
  }, [reload, morgues]);
  return { records, reload };
}
