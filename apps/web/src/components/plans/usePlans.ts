"use client";

import { useEffect } from "react";
import { useArgos } from "@/lib/store";
import type { Plan } from "@/lib/plans";

const NONE: readonly Plan[] = [];

/** Les plans du registre, lus à l'ouverture et quand les droits du compte changent ; le flux temps réel les tient ensuite. */
export function usePlans(): { plans: readonly Plan[]; read: boolean } {
  const register = useArgos((s) => s.plansRegister);
  const permissions = useArgos((s) => s.permissions);
  const loadPlans = useArgos((s) => s.loadPlans);
  useEffect(() => {
    void loadPlans();
  }, [loadPlans, permissions]);
  return { plans: register?.plans ?? NONE, read: register !== null };
}
