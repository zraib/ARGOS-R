"use client";

import { useEffect } from "react";
import { useArgos } from "@/lib/store";
import type { Incident, NrbcSubstance } from "@/lib/types";

/** La substance déclarée et ses distances ERG, lues au catalogue quand il y en a une. */
export function useSubstance(nrbc: Incident["nrbc"]): { substance?: NrbcSubstance; distances?: NrbcSubstance["large"] } {
  const substances = useArgos((s) => s.nrbcSubstances);
  const ensure = useArgos((s) => s.ensureNrbcSubstances);
  const id = nrbc?.substanceId;
  useEffect(() => {
    if (id) void ensure();
  }, [id, ensure]);
  const substance = id ? substances.find((s) => s.id === id) : undefined;
  // Même défaut prudent que l'API : sans ampleur déclarée, le grand déversement.
  return { substance, distances: nrbc?.spill === "small" ? substance?.small : substance?.large };
}
