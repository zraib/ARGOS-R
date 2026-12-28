"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * La largeur réelle d'un conteneur, suivie en continu : un graphique se
 * dessine à sa taille, il n'est pas mis à l'échelle (ses étiquettes
 * rétréciraient avec lui).
 */
export function useWidth<T extends HTMLElement>(initial = 560): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const next = Math.round(e.contentRect.width);
      if (next > 0) setW(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
