"use client";

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";

type Sent<T> = { data?: T; error?: unknown; response: Response };

/**
 * Un geste sur une famille ou une demande : envoyé, refusé avec les mots du
 * serveur, ou confirmé d'un message bref. Rend le registre à jour, `null` si
 * rien n'a été enregistré.
 */
export function useFamilyGesture() {
  const m = useModules().familles;
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const play = async <T>(send: () => Promise<Sent<T>>, saved: string | ((data: T) => string)): Promise<T | null> => {
    setBusy(true);
    setError(null);
    const res = await send().catch(() => null);
    setBusy(false);
    if (!res?.response.ok || res.data === undefined) {
      const said = (res?.error as { message?: unknown } | undefined)?.message;
      const own = res && [400, 409].includes(res.response.status) && typeof said === "string";
      setError(own ? said : m.err);
      return null;
    }
    showToast(typeof saved === "string" ? saved : saved(res.data));
    return res.data;
  };
  return { busy, error, setError, play };
}
