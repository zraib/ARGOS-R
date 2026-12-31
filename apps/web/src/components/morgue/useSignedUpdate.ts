"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useModules } from "@/lib/store";
import type { MortuaryRecord } from "@/lib/types";

type Body = Omit<Parameters<typeof api.updateMortuaryRecord>[2], "password">;

/**
 * Enregistrer un geste signé sur le dossier d'un corps. Le mot de passe est
 * vérifié par le serveur ; un refus du mot de passe se dit sous son champ, une
 * règle de la morgue sous l'action.
 */
export function useSignedUpdate(record: MortuaryRecord) {
  const m = useModules();
  const [password, set] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (body: Body): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setPwError(null);
    const res = await api.updateMortuaryRecord(record.mid, record.id, { ...body, password }).catch(() => null);
    setBusy(false);
    if (res && !res.error && res.response.ok) return true;
    const code = res?.response?.status;
    const message = (res?.error as { message?: unknown } | undefined)?.message;
    if (code === 403 && typeof message === "string" && /mot de passe/i.test(message)) setPwError(m.morgue.pw_wrong);
    else setError((code === 403 || code === 409) && typeof message === "string" ? message : m.resp.err_denied);
    return false;
  };

  return {
    send,
    busy,
    error,
    signature: { value: password, onChange: (v: string) => (set(v), setPwError(null)), error: pwError, disabled: busy },
    signed: password !== "",
  };
}
