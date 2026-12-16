"use client";

// ============================================================================
// IRIS — la fiche ouverte d'une liste, tenue dans l'adresse
//
// `/capacite/opsnet?unite=U2`, `/capacite/abris?abri=S3` : une fiche se
// partage par un lien, se rouvre au rechargement, et le bouton « précédent »
// du navigateur la referme. L'ancienne sélection du magasin (`selUnit`,
// posée par la carte avant de mener ici) est reprise une fois, à l'arrivée,
// puis l'adresse fait foi.
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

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
      router.push(`${path}?${param}=${encodeURIComponent(id)}`, { scroll: true });
    },
    [param, path, router],
  );
  const clear = legacy?.clear;
  const close = useCallback(() => {
    clear?.();
    router.push(path, { scroll: true });
  }, [clear, path, router]);

  return { id: fromUrl ?? arrivee, open, close };
}
