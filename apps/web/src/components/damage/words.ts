"use client";

import type { Signal } from "@/components/console";
import type { Tone } from "@/components/ui/Pill";
import { wordsOf, type DamageGrade, type DamageKind, type Habitability } from "@/lib/damage";
import { useModules } from "@/lib/store";
import type { DamageFailure } from "@/lib/store/slices/damage";

/** Teinte d'un grade EMS-98 : du vert (négligeable) au rouge (très grave, destruction). */
export const GRADE_TONE: Record<DamageGrade, Tone> = { 1: "green", 2: "blue", 3: "amber", 4: "red", 5: "red" };
/** Clé du libellé d'un grade dans le dictionnaire des modules. */
const GRADE_KEY = { 1: "g1", 2: "g2", 3: "g3", 4: "g4", 5: "g5" } as const satisfies Record<DamageGrade, string>;
export const STATE_TONE: Record<Habitability, Tone> = { ok: "green", restricted: "amber", no: "red" };
export const SIGNAL_OF: Partial<Record<Tone, Signal>> = { green: "ok", blue: "info", amber: "warn", red: "crit" };

/** Ce qu'un constat dit, dans les mots de sa nature. */
export function useDamageWords() {
  const m = useModules();
  const c = m.conduite.damage;
  return {
    c,
    state: (kind: DamageKind, h: Habitability) => c.states[wordsOf(kind)][h],
    grade: (g: DamageGrade) => m.damage[GRADE_KEY[g]],
    /** « 4 », sans ce qu'il veut dire : pour une colonne étroite. */
    gradeDigit: (g: DamageGrade) => m.damage[GRADE_KEY[g]].split("·")[0].trim(),
    /** Pourquoi un geste n'a pas abouti : les mots du serveur s'il en a, sinon les nôtres. */
    failure: ({ reason, said }: { reason: DamageFailure; said?: string }) =>
      said ?? { denied: c.err_denied, invalid: c.err_invalid, missing: c.err_missing, conflict: c.err_conflict, network: c.err_network }[reason],
  };
}
