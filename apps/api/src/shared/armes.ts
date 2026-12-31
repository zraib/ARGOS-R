// ============================================================================
// IRIS — le grade et l'arme, devant le nom d'un militaire
//
// Réponse 12 du commandement (31 décembre 2026) : le grade et l'arme se lisent
// devant le nom, partout. L'arme est choisie dans une liste fermée ; elle se dit
// comme on la dit : « Colonel d'infanterie Tarik Mansouri ».
// ============================================================================

export const ARMES = [
  "infanterie", "parachutistes", "blindes", "artillerie", "genie", "transmissions", "train",
  "materiel", "intendance", "sante", "air", "marine", "gendarmerie",
] as const;
export type Arme = (typeof ARMES)[number];

const PHRASE: Record<Arme, string> = {
  infanterie: "d'infanterie",
  parachutistes: "des parachutistes",
  blindes: "des blindés",
  artillerie: "d'artillerie",
  genie: "du génie",
  transmissions: "des transmissions",
  train: "du train",
  materiel: "du matériel",
  intendance: "de l'intendance",
  sante: "de la santé",
  air: "de l'air",
  marine: "de la marine",
  gendarmerie: "de la gendarmerie",
};

export function isArme(x: unknown): x is Arme {
  return typeof x === "string" && (ARMES as readonly string[]).includes(x);
}

/** Ce qui se lit devant le nom. Un « Médecin-Colonel » dit déjà son service ; une arme sans grade ne se dit pas. */
export function rankTitle(p: { grade?: string; arme?: string | null }): string | undefined {
  const grade = p.grade?.trim();
  if (!grade) return undefined;
  if (!isArme(p.arme) || (p.arme === "sante" && /^(médecin|pharmacien|dentiste|vétérinaire)/i.test(grade))) return grade;
  return `${grade} ${PHRASE[p.arme]}`;
}
