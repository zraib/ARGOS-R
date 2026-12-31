"use client";

// ============================================================================
// IRIS — le stock d'un hôpital de campagne, lu et tenu (ADR 0056)
//
// Le flux temps réel relit le réseau (`fieldHosps`) dès qu'un stock change : le
// stock ouvert se relit avec lui. Un geste rend le stock tel qu'il est devenu.
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useFormat } from "@/lib/i18n/useFormat";
import { counted, type FieldStock, type StockUnit } from "@/lib/stock";
import { useArgos, useModules } from "@/lib/store";

type Reply = { data?: FieldStock; error?: unknown; response: { status: number } };

export interface StockDesk {
  stock: FieldStock | null;
  /** La lecture a échoué, et rien n'a jamais été lu. */
  failed: boolean;
  /** Le stock rendu par un geste remplace celui de l'écran. */
  keep: (next: FieldStock) => void;
}

export function useFieldStock(fieldId: string): StockDesk {
  const [stock, setStock] = useState<FieldStock | null>(null);
  const [failed, setFailed] = useState(false);
  const network = useArgos((s) => s.fieldHosps);
  useEffect(() => {
    let current = true;
    void api
      .getFieldStock(fieldId)
      .then((res) => {
        if (!current) return;
        if (res.data) setStock(res.data);
        setFailed(!res.data);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [fieldId, network]);
  return { stock, failed: failed && stock === null, keep: setStock };
}

/** Un geste sur le stock : confirmé d'un message bref, ou refusé avec les mots du serveur. */
export function useStockGesture(desk: StockDesk) {
  const s = useModules().stock;
  const showToast = useArgos((st) => st.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = async (send: () => Promise<Reply>, said: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const res = await send();
      if (!res.data) {
        const message = (res.error as { message?: unknown } | undefined)?.message;
        setError(typeof message === "string" && res.response.status < 500 ? message : s.failed);
        return false;
      }
      desk.keep(res.data);
      showToast(said);
      return true;
    } catch {
      setError(s.failed);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, play };
}

/** « 12 poches », accordé et chiffré dans la langue de l'écran. */
export function useQuantity(): (unit: StockUnit, n: number) => string {
  const { units } = useModules().stock;
  const lang = useArgos((s) => s.lang);
  const { n: shown } = useFormat();
  return useCallback((unit, n) => counted(units[unit], n, shown(n), lang), [units, lang, shown]);
}
