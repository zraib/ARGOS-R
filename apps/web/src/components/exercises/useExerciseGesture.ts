"use client";

import { useState } from "react";
import type { ExerciseView } from "@/lib/exercises";
import { useArgos, useModules } from "@/lib/store";
import type { Answer, CommandResult } from "@/lib/store/slices/command";

/** Un geste sur le registre : envoyé, confirmé d'un message bref, ou refusé avec les mots du serveur. */
export function useExerciseGesture() {
  const x = useModules().exercice;
  const act = useArgos((s) => s.exerciseAct);
  const eraseOne = useArgos((s) => s.eraseExercise);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function settle<T>(sent: Promise<CommandResult<T>>, said: string): Promise<T | null> {
    setBusy(true);
    setError(null);
    const res = await sent;
    setBusy(false);
    if (!res.ok) {
      setError(res.detail ?? x.refused);
      return null;
    }
    showToast(said);
    return res.data;
  }
  return {
    busy,
    error,
    play: (send: () => Answer<ExerciseView>, said: string) => settle(act(send), said),
    /** Vrai une fois effacé. */
    erase: async (id: string) => (await settle(eraseOne(id).then((r) => (r.ok ? { ...r, data: true } : r)), x.erase.done)) === true,
  };
}
