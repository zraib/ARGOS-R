"use client";

import { useState } from "react";
import { releaseText, type ReleaseView } from "@/lib/releases";
import { useArgos, useModules } from "@/lib/store";

/** IRIS n'écrit pas à la presse : le texte s'emporte. */
export function useCopyRelease(release: ReleaseView) {
  const c = useModules().communiques;
  const word = useModules().exercice.word;
  const exercise = useArgos((s) => s.exercise);
  const showToast = useArgos((s) => s.showToast);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exercise ? `${word.toUpperCase()} — ${word.toUpperCase()} — ${word.toUpperCase()}\n\n${releaseText(release)}` : releaseText(release));
      setCopied(true);
      showToast(c.done_toast.copied);
    } catch {
      // Hors HTTPS, ou refusé par le navigateur.
      showToast(c.copy_failed);
    }
  };
  return { copy, copied };
}
