"use client";

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";

/** Entrer dans l'exercice ouvert ; un refus se dit avec les mots du serveur. */
export function useEnterExercise() {
  const x = useModules().exercice;
  const go = useArgos((s) => s.enterExercise);
  const showToast = useArgos((s) => s.showToast);
  const [entering, setEntering] = useState(false);
  const enter = async (id: string) => {
    if (entering) return;
    setEntering(true);
    const res = await go(id);
    // En cas de succès, la page se recharge : le bouton reste occupé jusque-là.
    if (res.ok) return;
    setEntering(false);
    showToast(res.detail ?? x.enter_failed);
  };
  return { enter, entering };
}
