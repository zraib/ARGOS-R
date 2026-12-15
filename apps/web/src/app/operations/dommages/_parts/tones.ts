import type { Tone } from "@/components/ui/Pill";
import type { DamageGrade, Habitability } from "@/lib/damage";

/** Teinte d'un grade EMS-98 : du vert (négligeable) au rouge (très grave, destruction). */
export const GRADE_TONE: Record<DamageGrade, Tone> = { 1: "green", 2: "blue", 3: "amber", 4: "red", 5: "red" };
/** Clé du libellé d'un grade dans le dictionnaire des modules. */
export const GRADE_KEY = { 1: "g1", 2: "g2", 3: "g3", 4: "g4", 5: "g5" } as const satisfies Record<DamageGrade, string>;
/** Teinte et libellé d'une habitabilité. */
export const HAB: Record<Habitability, { tone: Tone; key: "hab_ok" | "hab_restricted" | "hab_no" }> = {
  ok: { tone: "green", key: "hab_ok" },
  restricted: { tone: "amber", key: "hab_restricted" },
  no: { tone: "red", key: "hab_no" },
};
