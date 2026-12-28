"use client";

// Le plan de site d'une configuration, recalculé seulement quand elle change
// VRAIMENT : le magasin rend un nouvel objet à chaque actualisation, et
// reconstruire la maquette pour une fiche identique la ferait clignoter.

import { useEffect, useMemo, useState } from "react";
import { planShelter, type ShelterConfig, type SitePlan } from "@/lib/maquette";

/** `settle` : attente, en ms, après la dernière frappe avant de reconstruire. */
export function useSitePlan(config: ShelterConfig, settle = 0): SitePlan {
  const key = JSON.stringify(config);
  const [held, setHeld] = useState(key);
  useEffect(() => {
    if (settle === 0) return setHeld(key);
    const timer = setTimeout(() => setHeld(key), settle);
    return () => clearTimeout(timer);
  }, [key, settle]);
  const used = settle === 0 ? key : held;
  return useMemo(() => planShelter(JSON.parse(used) as ShelterConfig), [used]);
}
