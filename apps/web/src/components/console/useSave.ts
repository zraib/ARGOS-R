"use client";

import { useState } from "react";
import { useModules } from "@/lib/store";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";

/**
 * L'envoi d'une fenêtre : occupée pendant l'appel, puis le motif du refus tel
 * que le serveur l'écrit, ou la phrase d'une liaison coupée. `done` ne court
 * que si l'enregistrement a réussi.
 */
export function useSave() {
  const d = useModules().registres;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (call: () => Promise<{ error?: unknown; response: Response }>, done: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    let refused: string | null = null;
    try {
      const res = await call();
      if (res.error || !res.response.ok) refused = registresFailure(failureOf(res.response.status), d, messageOf(res.error));
    } catch {
      refused = d.err_network;
    }
    setBusy(false);
    if (refused) setError(refused);
    else done();
  };
  return { busy, error, clear: () => setError(null), save };
}
