"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Plusieurs gestes arrivent souvent ensemble : on relit une fois pour tous. */
const SETTLE_MS = 700;

export type ReadingStatus = "loading" | "ready" | "denied" | "error";

export interface Reading<T> {
  data: T | null;
  status: ReadingStatus;
  retry: () => void;
  /** Pose ce qu'un geste vient de rendre, sans attendre la relecture. */
  put: (data: T) => void;
}

/**
 * Une lecture de l'API tenue à jour : relue quand `key` change et quand `turn`
 * avance (le flux temps réel). Une relecture qui échoue garde ce qui est affiché.
 */
export function useReading<T>(key: string, read: (key: string) => Promise<{ data?: T; response: Response }>, turn: number, open = true): Reading<T> {
  const [held, setHeld] = useState<{ key: string; data: T } | null>(null);
  const [status, setStatus] = useState<ReadingStatus>("loading");
  const last = useRef(0);
  const reader = useRef(read);
  reader.current = read;

  const load = useCallback(async () => {
    const mine = ++last.current;
    const res = await reader.current(key).catch(() => null);
    // Une réponse tardive n'écrase ni une plus récente, ni celle d'une autre fiche.
    if (mine !== last.current) return;
    if (res?.response.ok && res.data !== undefined) {
      setHeld({ key, data: res.data });
      setStatus("ready");
    } else {
      setStatus(res?.response.status === 403 ? "denied" : "error");
    }
  }, [key]);

  useEffect(() => {
    setStatus("loading");
    if (!open) return;
    void load();
    return () => {
      last.current += 1;
    };
  }, [load, open]);

  const seen = useRef(turn);
  useEffect(() => {
    if (!open || seen.current === turn) return;
    const timer = setTimeout(() => {
      seen.current = turn;
      void load();
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [turn, load, open]);

  const put = useCallback(
    (data: T) => {
      // Une lecture partie avant le geste rapporterait l'état d'avant.
      last.current += 1;
      setHeld({ key, data });
      setStatus("ready");
    },
    [key],
  );

  return { data: held?.key === key ? held.data : null, status, retry: () => void load(), put };
}
