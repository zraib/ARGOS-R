// ============================================================================
// IRIS — les besoins d'un abri, choisis dans une liste (ADR 0035)
//
// Les besoins d'un abri se déclaraient en texte libre : « Couvertures, eau ».
// Ils se choisissent désormais dans une liste fixe, comme les capacités d'une
// unité : chaque besoin a un code, se lit dans la langue de l'écran et se
// compte d'un abri à l'autre. Le texte libre reste, pour ce que la liste ne
// dit pas (« lait sans lactose pour 3 nourrissons »).
//
// Un abri enregistré avant la liste reçoit, à la relecture, les besoins que
// son texte nomme ; le reste du texte demeure en remarque.
// ============================================================================

export const SHELTER_NEEDS = [
  "eau",
  "vivres",
  "couvertures",
  "tentes",
  "medical",
  "sanitaires",
  "eclairage",
  "chauffage",
  "vetements",
  "enfance",
  "psy",
  "personnel",
] as const;

export type ShelterNeed = (typeof SHELTER_NEEDS)[number];

/** Libellés français (journal, assistant, documentation) ; l'écran a les siens, par langue. */
export const SHELTER_NEED_LABELS: Record<ShelterNeed, string> = {
  eau: "Eau potable",
  vivres: "Vivres et repas",
  couvertures: "Couvertures et literie",
  tentes: "Tentes",
  medical: "Soins et médicaments",
  sanitaires: "Sanitaires et hygiène",
  eclairage: "Éclairage et électricité",
  chauffage: "Chauffage",
  vetements: "Vêtements",
  enfance: "Lait infantile et couches",
  psy: "Soutien psychologique",
  personnel: "Renfort en personnel",
};

/** Les mots qui nomment chaque besoin dans un texte libre (sans accents, en minuscules). */
const WORDS: Record<ShelterNeed, RegExp> = {
  eau: /\beaux?\b/,
  vivres: /\b(vivres?|nourriture|repas|rations?|alimentation|alimentaires?)\b/,
  couvertures: /\b(couvertures?|literie|matelas|duvets?)\b/,
  tentes: /\btentes?\b/,
  medical: /\b(medica(l|ux|ments?)|soins?|sante|pharmacie)\b/,
  sanitaires: /\b(sanitaires?|hygiene|toilettes?|latrines?|douches?)\b/,
  eclairage: /\b(eclairage|electricite|lumiere|groupes? electrogenes?)\b/,
  chauffage: /\b(chauffages?|chauffe|poeles?)\b/,
  vetements: /\b(vetements?|habits?)\b/,
  enfance: /\b(lait|couches?|bebes?|infantiles?|nourrissons?)\b/,
  psy: /\b(psy\w*|soutien moral)\b/,
  personnel: /\b(personnel|renforts?|benevoles?|encadrement)\b/,
};

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr");

/** Garde de type : la valeur est-elle un besoin connu ? */
export function isShelterNeed(v: unknown): v is ShelterNeed {
  return typeof v === "string" && (SHELTER_NEEDS as readonly string[]).includes(v);
}

/** Les besoins dans l'ordre de la liste, sans doublon ni valeur inconnue. */
export function orderNeeds(items: readonly unknown[]): ShelterNeed[] {
  const set = new Set(items.filter(isShelterNeed));
  return SHELTER_NEEDS.filter((n) => set.has(n));
}

/**
 * Lit un texte libre de besoins : les besoins qu'il nomme, et ce qui reste
 * (« — » s'il ne reste rien). Chaque morceau séparé par une virgule, un
 * point-virgule, une barre ou un « et » est lu à part ; un morceau qui ne
 * nomme aucun besoin reste tel quel dans la remarque.
 */
export function splitShelterNeeds(text: string | undefined): { needItems: ShelterNeed[]; needs: string } {
  const raw = (text ?? "").trim();
  if (!raw || raw === "—" || raw === "-") return { needItems: [], needs: "—" };
  const found = new Set<ShelterNeed>();
  const rest: string[] = [];
  for (const part of raw.split(/\s*(?:[,;/+\n]|\bet\b)\s*/i)) {
    const p = part.trim();
    if (!p) continue;
    const f = fold(p);
    const hits = SHELTER_NEEDS.filter((n) => WORDS[n].test(f));
    if (hits.length) hits.forEach((h) => found.add(h));
    else rest.push(p);
  }
  return { needItems: orderNeeds([...found]), needs: rest.length ? rest.join(", ") : "—" };
}
