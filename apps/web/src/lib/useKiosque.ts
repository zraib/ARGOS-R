"use client";

import { useSyncExternalStore } from "react";
import { kiosque, type KioskState } from "@/lib/kiosque";

/** État du plein écran de ce poste, suivi en direct. */
export function useKiosque(): KioskState {
  return useSyncExternalStore(kiosque.subscribe, kiosque.get, kiosque.getServer);
}
