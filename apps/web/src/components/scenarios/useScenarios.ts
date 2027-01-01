"use client";

import { useEffect } from "react";
import { useArgos } from "@/lib/store";
import type { Scenario } from "@/lib/scenarios";

const NONE: readonly Scenario[] = [];

/** Les scénarios du registre, lus à l'ouverture et quand les droits du compte changent ; le flux temps réel les tient ensuite. */
export function useScenarios(): { scenarios: readonly Scenario[]; read: boolean } {
  const register = useArgos((s) => s.scenariosRegister);
  const permissions = useArgos((s) => s.permissions);
  const loadScenarios = useArgos((s) => s.loadScenarios);
  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios, permissions]);
  return { scenarios: register?.scenarios ?? NONE, read: register !== null };
}
