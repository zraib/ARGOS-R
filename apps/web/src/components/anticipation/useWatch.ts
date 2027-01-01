"use client";

// ============================================================================
// IRIS — la vigilance d'un écran ouvert
//
// Lue à l'ouverture, relue toutes les cinq minutes et au retour sur l'onglet ;
// entre-temps, le flux temps réel annonce ce que la vigie a vu changer. Les
// lectures de détail (séismes, prévision d'une région, projections) suivent le
// même compteur.
// ============================================================================

import { useEffect } from "react";
import { useArgos } from "@/lib/store";
import { hasPermission } from "@/lib/permissions";
import { useReading, type Reading } from "@/lib/useReading";

const REFRESH_MS = 5 * 60_000;

/** Tient la vigilance à jour tant que l'écran est ouvert. */
export function useWatch() {
  const permissions = useArgos((s) => s.permissions);
  const watch = useArgos((s) => s.watch);
  const status = useArgos((s) => s.watchStatus);
  const loadWatch = useArgos((s) => s.loadWatch);
  const refreshWatch = useArgos((s) => s.refreshWatch);
  useEffect(() => {
    void loadWatch();
  }, [permissions, loadWatch]);
  useEffect(() => {
    const timer = window.setInterval(refreshWatch, REFRESH_MS);
    const back = () => document.visibilityState === "visible" && refreshWatch();
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [refreshWatch]);
  return { watch, status, retry: loadWatch };
}

/** Une lecture de détail, relue quand la vigilance l'est ; elle attend de savoir que le compte y a droit. */
export function useWatchReading<T>(key: string, read: (key: string) => Promise<{ data?: T; response: Response }>): Reading<T> {
  const open = useArgos((s) => s.permissions !== null && hasPermission(s.permissions, "seismic:view"));
  return useReading(key, read, useArgos((s) => s.watchTurn), open);
}
