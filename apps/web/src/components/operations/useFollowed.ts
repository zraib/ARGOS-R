"use client";

import { useEffect, useRef } from "react";
import { useArgos } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** L'opération suivie, si ce compte la voit encore ; `null` : toutes. */
export function useFollowed(): Incident | null {
  return useArgos((s) => (s.followedId ? (s.incidents.find((i) => i.id === s.followedId) ?? null) : null));
}

/**
 * Ce qui borne un écran : l'identifiant de l'opération suivie, ou rien.
 *
 * `opened` est l'opération de la fiche que l'adresse demande : une alerte peut
 * mener à une autre opération que celle qu'on suit, et l'écran les montre alors
 * toutes plutôt que d'ouvrir une fiche absente de sa propre liste.
 */
export function useScope(opened?: string): string | null {
  const followed = useFollowed()?.id ?? null;
  const follow = useArgos((s) => s.follow);
  const at = useRef(followed);
  at.current = followed;
  useEffect(() => {
    if (opened && at.current && opened !== at.current) follow(null);
  }, [opened, follow]);
  return followed;
}
