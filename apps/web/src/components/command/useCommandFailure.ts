"use client";

import { useArgos, useModules } from "@/lib/store";
import type { CommandResult } from "@/lib/store/slices/command";

/**
 * Ce qu'il faut écrire quand un geste n'aboutit pas : la phrase du serveur si
 * l'écran est en français (elle nomme la règle), sinon le motif général.
 */
export function useCommandFailure(): (r: Extract<CommandResult<unknown>, { ok: false }>) => string {
  const f = useModules().dispositif.failure;
  const lang = useArgos((s) => s.lang);
  return (r) => (lang === "fr" && r.detail && r.reason !== "network" ? r.detail : f[r.reason]);
}
