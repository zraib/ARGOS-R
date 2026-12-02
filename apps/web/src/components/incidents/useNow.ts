"use client";

import { useEffect, useState } from "react";

/** L'heure courante, rafraîchie à intervalle : l'âge d'un incident avance sans rechargement. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}
