"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { SubstanceDetail } from "@/lib/nrbc/substance";
import type { Incident } from "@/lib/types";

/** Où en est la lecture de la substance d'un incident : rien à lire, en cours, manquée, ou lue avec ses distances. */
export type SubstanceReading =
  | { state: "none" }
  | { state: "reading" }
  | { state: "failed"; retry: () => void }
  | { state: "read"; substance: SubstanceDetail; distances?: SubstanceDetail["large"] };

/**
 * La substance identifiée sur un incident, lue par l'incident et non par le
 * référentiel (ADR 0098) : l'hôpital qui reçoit les blessés et l'unité engagée
 * n'ouvrent pas le référentiel, et lisaient « pas encore identifiée » d'un
 * chlore connu de tous.
 */
export function useIncidentSubstance({ id, nrbc }: Pick<Incident, "id" | "nrbc">): SubstanceReading {
  const wanted = nrbc?.family === "C" ? nrbc.substanceId : undefined;
  const [got, setGot] = useState<{ key: string; substance: SubstanceDetail | null } | null>(null);
  const [turn, setTurn] = useState(0);
  const key = wanted ? `${id}/${wanted}/${turn}` : null;
  const retry = useCallback(() => setTurn((n) => n + 1), []);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    void api.getIncidentSubstance(id).then(
      ({ data }) => alive && setGot({ key, substance: data ?? null }),
      () => alive && setGot({ key, substance: null }),
    );
    return () => {
      alive = false;
    };
  }, [key, id]);
  if (!key) return { state: "none" };
  if (got?.key !== key) return { state: "reading" };
  if (!got.substance) return { state: "failed", retry };
  // Même défaut prudent que l'API : sans ampleur déclarée, le grand déversement.
  return { state: "read", substance: got.substance, distances: nrbc?.spill === "small" ? got.substance.small : got.substance.large };
}
