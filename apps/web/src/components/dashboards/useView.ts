"use client";

// ============================================================================
// IRIS — l'onglet d'un registre, tenu dans l'adresse
//
// `/capacite/opsnet?vue=reseau` : un onglet se partage et survit au
// rechargement. Le premier onglet, le tableau de bord, est l'adresse nue.
// L'adresse est remplacée, pas empilée : « précédent » quitte l'écran, il ne
// rejoue pas les onglets.
// ============================================================================

import { useCallback } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** L'adresse d'un onglet ; `extra` pose ou retire d'autres paramètres. */
export function viewQuery(search: string, view: string | null, extra: Readonly<Record<string, string | null>> = {}): string {
  const p = new URLSearchParams(search);
  const put = (key: string, value: string | null) => (value === null ? p.delete(key) : p.set(key, value));
  put("vue", view);
  for (const [key, value] of Object.entries(extra)) put(key, value);
  const q = p.toString();
  return q ? `?${q}` : "";
}

export function useView<V extends string>(views: readonly V[], first: V): [V, (view: V, extra?: Readonly<Record<string, string | null>>) => void] {
  const asked = useSearchParams().get("vue");
  const path = usePathname();
  const view = views.includes(asked as V) ? (asked as V) : first;
  const go = useCallback(
    (next: V, extra?: Readonly<Record<string, string | null>>) => {
      window.history.replaceState(null, "", `${path}${viewQuery(window.location.search, next === first ? null : next, extra)}`);
      // Un clic au bas du tableau de bord ouvre l'onglet à son début, pas au milieu de sa liste.
      document.querySelector("main")?.scrollTo({ top: 0 });
    },
    [first, path],
  );
  return [view, go];
}
