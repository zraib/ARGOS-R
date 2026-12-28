"use client";

// ============================================================================
// IRIS — la fiche ouverte d'une liste, tenue dans l'adresse
//
// `/capacite/opsnet?unite=U2`, `/capacite/abris?abri=S3` : une fiche se
// partage par un lien, se rouvre au rechargement, et le bouton « précédent »
// du navigateur la referme. L'ancienne sélection du magasin (`selUnit`,
// posée par la carte avant de mener ici) est reprise une fois, à l'arrivée,
// puis l'adresse fait foi. L'onglet d'où la fiche s'ouvre (`?vue=`) reste
// dans l'adresse : la refermer y ramène.
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** L'adresse d'une fiche, ou de sa liste (`id` nul), sans perdre l'onglet en cours. */
export function recordHref(path: string, search: string, param: string, id: string | null): string {
  const view = new URLSearchParams(search).get("vue");
  const p = new URLSearchParams();
  if (id) p.set(param, id);
  if (view) p.set("vue", view);
  const q = p.toString();
  return q ? `${path}?${q}` : path;
}

export function useRecordParam(param: string, legacy?: { id: string | null; clear: () => void }): {
  id: string | null;
  open: (id: string) => void;
  close: () => void;
} {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const fromUrl = params.get(param);
  // La sélection du magasin, reprise à l'arrivée seulement si l'adresse n'en porte pas.
  const [arrivee, setArrivee] = useState<string | null>(() => (fromUrl ? null : (legacy?.id ?? null)));

  useEffect(() => {
    if (!arrivee) return;
    router.replace(`${path}?${param}=${encodeURIComponent(arrivee)}`, { scroll: false });
    setArrivee(null);
  }, [arrivee, param, path, router]);

  const open = useCallback(
    (id: string) => {
      router.push(recordHref(path, window.location.search, param, id), { scroll: true });
    },
    [param, path, router],
  );
  const clear = legacy?.clear;
  const close = useCallback(() => {
    clear?.();
    router.push(recordHref(path, window.location.search, param, null), { scroll: true });
  }, [clear, param, path, router]);

  return { id: fromUrl ?? arrivee, open, close };
}
