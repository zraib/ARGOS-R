"use client";

// ============================================================================
// IRIS — un geste du triage : l'envoi, l'attente, la raison d'un échec
//
// Toutes les fenêtres et tous les boutons du triage passent par ici. Quand le
// serveur explique son refus (« Plus de lit libre à… »), c'est sa phrase qu'on
// lit ; sinon, celle de l'écran.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import type { ConduiteDict } from "@/lib/i18n/areas/conduite.fr";
import type { TriageResult } from "@/lib/store/slices/triage";

export function triageFailure(res: Extract<TriageResult, { ok: false }>, c: ConduiteDict["triage"]): string {
  return res.detail ?? { denied: c.err_denied, conflict: c.err_conflict, invalid: c.err_invalid, network: c.err_network }[res.reason];
}

export function useTriageGesture() {
  const c = useModules().conduite.triage;
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Joue le geste ; `true` quand le serveur l'a inscrit. */
  const play = async (call: () => Promise<TriageResult>, toast: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    const res = await call();
    setBusy(false);
    if (!res.ok) {
      setError(triageFailure(res, c));
      return false;
    }
    showToast(toast);
    return true;
  };

  return { busy, error, setError, play };
}
