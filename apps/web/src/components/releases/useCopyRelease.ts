"use client";

import { useState } from "react";
import { copyText } from "@/lib/clipboard";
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
    const banner = word.toUpperCase();
    const done = await copyText(exercise ? `${banner} — ${banner} — ${banner}\n\n${releaseText(release)}` : releaseText(release));
    setCopied(done);
    showToast(done ? c.done_toast.copied : c.copy_failed);
  };
  return { copy, copied };
}
