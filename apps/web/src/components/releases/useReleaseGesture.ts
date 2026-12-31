"use client";

import { useState } from "react";
import type { ReleaseView } from "@/lib/releases";
import { useArgos, useModules } from "@/lib/store";
import type { Answer } from "@/lib/store/slices/command";

/** Un geste du circuit : envoyé, confirmé d'un message bref, ou refusé avec les mots du serveur. */
export function useReleaseGesture() {
  const c = useModules().communiques;
  const act = useArgos((s) => s.releaseAct);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = async (send: () => Answer<ReleaseView>, said: string | ((r: ReleaseView) => string)): Promise<ReleaseView | null> => {
    setBusy(true);
    setError(null);
    const res = await act(send);
    setBusy(false);
    if (!res.ok) {
      setError(res.detail ?? c.failed);
      return null;
    }
    showToast(typeof said === "string" ? said : said(res.data));
    return res.data;
  };
  /** Ce qu'on dit quand un texte part : chez qui il est maintenant. */
  const gone = (r: ReleaseView) => (r.stage === "check" ? (r.desk === "far" ? c.done_toast.check_far : c.done_toast.check_coia) : r.stage === "approval" ? c.done_toast.approval : c.done_toast.draft);
  return { busy, error, play, gone };
}
