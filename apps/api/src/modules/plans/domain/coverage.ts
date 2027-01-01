// ============================================================================
// IRIS — ce qu'un plan couvre : quels aléas, quelles régions
//
// Les plans d'avant la veille des aléas n'ont que des textes libres (« Plan
// Inondation — Bassin de l'Ourika », « Marrakech-Safi »). On y lit les mots
// sans ambiguïté, et rien d'autre : un plan dont le texte ne dit pas l'aléa
// n'en couvre aucun, et l'écran montre le manque.
// ============================================================================

/** Les aléas qu'un plan peut couvrir ; les sept premiers sont suivis par la veille. */
export const PLAN_HAZARDS = ["quake", "flood", "rain", "wind", "cold", "heat", "fire", "nrbc", "epidemic"] as const;
export type PlanHazard = (typeof PLAN_HAZARDS)[number];

const WORDS: Record<PlanHazard, RegExp> = {
  quake: /seism|sism/,
  flood: /inondation|\bcrues?\b/,
  rain: /\bpluies?\b|\borages?\b|intemperie/,
  wind: /\bvents?\b|tempete|chergui/,
  cold: /\bfroid\b|\bneiges?\b|enneigement/,
  heat: /canicule|chaleur/,
  fire: /\bfeux?\b|incendie/,
  nrbc: /\bnrbc\b|chimique|nucleaire|radiologique|biologique|industriel/,
  epidemic: /epidemi|pandemi/,
};

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Les aléas nommés dans un texte. Une inondation vient de la pluie : le plan couvre les deux. */
export function hazardsInText(text: string): PlanHazard[] {
  const t = plain(text);
  const found = new Set(PLAN_HAZARDS.filter((h) => WORDS[h].test(t)));
  if (found.has("flood")) found.add("rain");
  return PLAN_HAZARDS.filter((h) => found.has(h));
}

/** La région que nomme une zone ; vide (tout le pays) pour « National », `null` quand le texte n'en dit rien. */
export function regionsInText(zone: string, regions: readonly string[]): string[] | null {
  const t = plain(zone);
  if (/national|maroc|royaume/.test(t)) return [];
  const named = regions.filter((r) => t.includes(plain(r)));
  return named.length > 0 ? named : null;
}
