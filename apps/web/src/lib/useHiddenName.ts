"use client";

// ============================================================================
// IRIS — le nom écrit à la place d'un moyen que ce compte ne voit pas
//
// Le serveur tait le nom d'un hôpital ou d'une morgue militaires à un compte
// civil et met un mot à sa place, en français. L'écran le dit dans sa langue.
// ============================================================================

import { useCallback } from "react";
import { MOYENS_FR } from "@/lib/i18n/areas/moyens.fr";
import { useModules } from "@/lib/store";

const KEYS = ["hidden_unit", "hidden_hospital", "hidden_morgue"] as const;

export function useHiddenName(): (nom: string) => string {
  const words = useModules().moyens;
  return useCallback((nom) => {
    const key = KEYS.find((k) => MOYENS_FR[k] === nom);
    return key ? words[key] : nom;
  }, [words]);
}
