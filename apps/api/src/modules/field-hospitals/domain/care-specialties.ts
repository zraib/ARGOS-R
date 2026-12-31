// ============================================================================
// IRIS — les spécialités de soins d'un hôpital de campagne (ADR 0035)
//
// Les mêmes clés que le référentiel des services d'un établissement, côté
// écran (`ARGOS_WARD_REFERENCE`) : un hôpital de campagne déclare ses
// spécialités dans la même liste qu'un hôpital ses services, pour qu'on
// puisse les comparer quand on oriente un blessé.
// ============================================================================

export const CARE_SPECIALTIES = [
  "urgences",
  "rea",
  "chirurgie",
  "orthopedie",
  "chir_digest",
  "medecine",
  "pediatrie",
  "maternite",
  "cardio",
  "pneumo",
  "neuro",
  "geriatrie",
  "hepato",
  "nephro",
  "rhumato",
  "orl",
  "ophtalmo",
  "oncologie",
  "psychiatrie",
  "reeducation",
] as const;

export type CareSpecialty = (typeof CARE_SPECIALTIES)[number];

/** Les spécialités dans l'ordre de la liste, sans doublon ; `null` si l'une est inconnue. */
export function readSpecialties(items: readonly unknown[]): CareSpecialty[] | null {
  if (!items.every((x) => typeof x === "string" && (CARE_SPECIALTIES as readonly string[]).includes(x))) return null;
  const set = new Set(items as CareSpecialty[]);
  return CARE_SPECIALTIES.filter((s) => set.has(s));
}

/** Les services d'un établissement portent un nom libre : ces mots y reconnaissent une spécialité. */
const WARD_WORDS: readonly (readonly [RegExp, CareSpecialty])[] = [
  [/reanim|soins intensifs|\busic\b|^rea\b/, "rea"],
  [/urgence/, "urgences"],
  [/ortho|trauma/, "orthopedie"],
  [/digesti|visceral/, "chir_digest"],
  [/pediatr/, "pediatrie"],
  [/matern|obstetr|gyneco/, "maternite"],
  [/cardio/, "cardio"],
  [/pneumo/, "pneumo"],
  [/neuro/, "neuro"],
  [/geriatr/, "geriatrie"],
  [/hepato|gastro/, "hepato"],
  [/nephro|dialyse/, "nephro"],
  [/rhumato/, "rhumato"],
  [/\borl\b/, "orl"],
  [/ophtalmo/, "ophtalmo"],
  [/onco/, "oncologie"],
  [/psychiatr/, "psychiatrie"],
  [/reeducation|readaptation/, "reeducation"],
  [/chirurg/, "chirurgie"],
  [/medecine/, "medecine"],
];

/** La spécialité d'un service d'après son nom ; `undefined` si rien ne la dit. */
export function specialtyOfWard(nom: string): CareSpecialty | undefined {
  const name = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return WARD_WORDS.find(([word]) => word.test(name))?.[1];
}
