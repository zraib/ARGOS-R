"use client";

import { useCallback } from "react";
import { useModules } from "@/lib/store";
import { referenceService } from "@/lib/wards";

/** Le nom d'un service dans la langue de l'écran ; un service nommé librement garde le nom qu'on lui a donné. */
export function useServiceName(): (nom: string) => string {
  const items = useModules().console.care.items as Record<string, string>;
  return useCallback((nom) => items[referenceService(nom) ?? ""] ?? nom, [items]);
}
