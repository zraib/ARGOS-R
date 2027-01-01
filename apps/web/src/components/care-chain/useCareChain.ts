"use client";

import { useMemo } from "react";
import { api } from "@/lib/api";
import type { CareChain } from "@/lib/care-chain";
import { useArgos } from "@/lib/store";
import { useHiddenName } from "@/lib/useHiddenName";
import { useReading } from "@/lib/useReading";

/** La chaîne d'une opération, relue quand une victime, un lit, une unité ou une place change. */
export function useCareChain(incidentId: string): { chain: CareChain | null; failed: boolean; retry: () => void } {
  const { data, status, retry } = useReading<CareChain>(incidentId, (id) => api.getCareChain(id), useArgos((s) => s.careTurn));
  const said = useHiddenName();
  // Un établissement que ce compte ne voit pas n'a qu'un mot pour nom : on le dit dans la langue de l'écran.
  const chain = useMemo(
    () => data && { ...data, sites: data.sites.map((x) => ({ ...x, nom: said(x.nom) })), morgues: data.morgues.map((x) => ({ ...x, nom: said(x.nom) })), gaps: data.gaps.map((g) => (g.nom ? { ...g, nom: said(g.nom) } : g)) },
    [data, said],
  );
  return { chain, failed: !data && (status === "error" || status === "denied"), retry };
}
