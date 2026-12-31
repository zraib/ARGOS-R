"use client";

import { useMemo } from "react";
import { unitsInPlace } from "@/lib/engagements";
import { useArgos } from "@/lib/store";

/** Les unités là où elles sont : pour toute distance, une unité arrivée sur zone compte depuis son opération. */
export function useUnitsInPlace() {
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  return useMemo(() => unitsInPlace(units, incidents, engagements), [units, incidents, engagements]);
}
