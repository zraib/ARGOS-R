"use client";

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";

/** Un geste sur une personne du bilan : envoyé, refusé avec les mots du serveur, ou confirmé par un message bref. */
export function useVictimGesture(onDone: () => void) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = async (send: () => Promise<{ error?: unknown; response: Response }>, saved: string) => {
    setBusy(true);
    setError(null);
    const res = await send().catch(() => null);
    setBusy(false);
    if (!res || res.error || !res.response.ok) {
      const message = (res?.error as { message?: unknown } | undefined)?.message;
      setError(res?.response.status === 409 && typeof message === "string" ? message : m.morgue.err_denied);
      return;
    }
    showToast(saved);
    onDone();
  };
  return { busy, error, play };
}
