// État d'une occupation hospitalière, partagé par le tableau ORSEC et l'analytique.

import type { Tone } from "@/components/ui/Pill";

/**
 * Occupation (en %) → état, aux paliers d'Hospinet : tendu à partir de 75 %,
 * critique à partir de 92 %. `key` désigne le libellé de l'état dans
 * `capacite.etat` — le même mot que sur les écrans de Capacité.
 */
export function loadState(pct: number): { tone: Tone; fill: string; key: "ok" | "tendu" | "critique" } {
  if (pct >= 92) return { tone: "red", fill: "bg-danger-500", key: "critique" };
  if (pct >= 75) return { tone: "amber", fill: "bg-amber-500", key: "tendu" };
  return { tone: "green", fill: "bg-emerald-500", key: "ok" };
}
