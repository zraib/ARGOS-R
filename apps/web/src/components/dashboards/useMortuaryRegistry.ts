"use client";

// ============================================================================
// IRIS — le registre des corps, lu une fois par écran
//
// Partagé par le service morgue (la liste, la fiche d'un site, le tableau de
// bord) et par l'accueil de la section Capacité, qui compte les emplacements
// libres. `enabled` faux : le compte n'y a pas droit, rien n'est demandé.
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useArgos } from "@/lib/store";
import type { MortuaryRecord } from "@/lib/types";

export interface MortuaryRegistry {
  records: MortuaryRecord[];
  loaded: boolean;
  failed: boolean;
  refresh: () => void;
}

export function useMortuaryRegistry(enabled = true): MortuaryRegistry {
  const reloadMorgues = useArgos((s) => s.reloadMorgues);
  const [records, setRecords] = useState<MortuaryRecord[]>([]);
  // Registre pas encore reçu, ou serveur muet : à dire, plutôt qu'un « aucun dossier » trompeur.
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(() => {
    if (!enabled) return;
    void reloadMorgues();
    void api.getMortuaryRegistry().then((res) => {
      setRecords(res.data ?? []);
      setFailed(!res.data);
      setLoaded(true);
    });
  }, [enabled, reloadMorgues]);
  useEffect(refresh, [refresh]);
  return { records, loaded, failed, refresh };
}
