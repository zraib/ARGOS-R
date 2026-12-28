"use client";

// ============================================================================
// IRIS — les relevés de capacité d'un tableau de bord
//
// Lus à l'ouverture, à chaque changement de durée, puis toutes les cinq
// minutes et au retour sur l'onglet. Une lecture qui échoue garde la courbe
// précédente : un réseau qui hésite ne vide pas l'écran.
// ============================================================================

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useArgos } from "@/lib/store";
import type { CapacityHistory } from "@/lib/dashboards/history";

const REFRESH_MS = 5 * 60_000;

export type HistoryStatus = "loading" | "ready" | "error";

export function useCapacityHistory(hours: number): { data: CapacityHistory | null; status: HistoryStatus } {
  const permissions = useArgos((s) => s.permissions);
  const [data, setData] = useState<CapacityHistory | null>(null);
  const [status, setStatus] = useState<HistoryStatus>("loading");

  useEffect(() => {
    if (permissions === null) return;
    let alive = true;
    const load = async () => {
      const res = await api.getCapacityHistory(hours).catch(() => null);
      if (!alive) return;
      if (res?.data) {
        setData(res.data);
        setStatus("ready");
      } else setStatus((s) => (s === "ready" ? s : "error"));
    };
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [hours, permissions]);

  return { data, status };
}
