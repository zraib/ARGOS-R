// État initial des formulaires de gestion de « Ma responsabilité ».
//
// Un formulaire de gestion RÉÉCRIT l'entité à l'enregistrement : son état de
// départ doit donc venir de l'entité LUE, jamais de valeurs de repli. Ces
// fonctions exigent l'entité chargée — un formulaire ne se monte qu'avec elle.

import type { Unit } from "@/lib/types";

/** Ce que le responsable d'une unité tient à jour (PATCH /units/:id). */
export interface UnitFormState {
  cmdt: string;
  eff: number;
  dispo: Unit["dispo"];
  readiness: number;
  capabilities: NonNullable<Unit["capabilities"]>;
}

/** État de départ du formulaire de gestion d'une unité : ses valeurs enregistrées. */
export function unitFormInitial(unit: Pick<Unit, "cmdt" | "eff" | "dispo" | "readiness" | "capabilities">): UnitFormState {
  return { cmdt: unit.cmdt, eff: unit.eff, dispo: unit.dispo, readiness: unit.readiness, capabilities: unit.capabilities ?? [] };
}

/**
 * Choix d'une liste déroulante : celui de l'utilisateur s'il en a fait un et
 * qu'il est toujours proposé, sinon le choix par défaut du moment. La valeur
 * affichée et la valeur envoyée restent ainsi la même, y compris quand la
 * liste arrive après l'ouverture du formulaire.
 */
export function pickOrDefault(picked: string, options: readonly string[], fallback: string | undefined): string {
  if (picked && options.includes(picked)) return picked;
  return fallback ?? "";
}
