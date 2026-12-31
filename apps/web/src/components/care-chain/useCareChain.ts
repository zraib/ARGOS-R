"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { CareChain } from "@/lib/care-chain";
import { useArgos } from "@/lib/store";

/** Plusieurs gestes arrivent souvent ensemble : la chaîne se relit une fois pour tous. */
const SETTLE_MS = 700;

/**
 * La chaîne d'une opération, relue quand une victime, un lit, une unité ou une
 * place change. Une relecture qui échoue garde ce qui est affiché.
 */
export function useCareChain(incidentId: string): { chain: CareChain | null; failed: boolean; retry: () => void } {
  const turn = useArgos((s) => s.careTurn);
  const [read, setRead] = useState<{ id: string; chain: CareChain } | null>(null);
  const [failed, setFailed] = useState(false);
  const last = useRef(0);

  const load = useCallback(async () => {
    const mine = ++last.current;
    const data = await api
      .getCareChain(incidentId)
      .then((r) => (r.response.ok ? r.data : undefined))
      .catch(() => undefined);
    // Une réponse tardive n'écrase pas une plus récente, ni celle d'une autre opération.
    if (mine !== last.current) return;
    setFailed(!data);
    if (data) setRead({ id: incidentId, chain: data });
  }, [incidentId]);

  useEffect(() => {
    void load();
    return () => {
      last.current += 1;
    };
  }, [load]);

  const seen = useRef(turn);
  useEffect(() => {
    if (seen.current === turn) return;
    const timer = setTimeout(() => {
      seen.current = turn;
      void load();
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [turn, load]);

  const chain = read?.id === incidentId ? read.chain : null;
  return { chain, failed: failed && !chain, retry: () => void load() };
}
