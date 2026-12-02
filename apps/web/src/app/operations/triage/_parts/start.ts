// ============================================================================
// Triage START — le code couleur des catégories
//
// Rouge, jaune, vert, noir : une convention de terrain, la même sur l'étiquette
// accrochée à la victime et sur cet écran. Ce ne sont PAS les couleurs d'état
// du design system (critique, tendu, nominal) et elles ne suivent pas le
// thème : un « jaune » qui virerait à l'ambre, ou un « noir » éclairci pour
// le thème sombre, ne correspondrait plus à l'étiquette que le secouriste a
// sous les yeux. Elles sont donc figées ici, à part, et nulle part ailleurs.
//
// Jamais employées en couleur de texte : toujours en aplat, avec le nom de la
// catégorie et son chiffre écrits à côté ou dessus.
// ============================================================================

import type { TriageColor } from "@/lib/data/modules";

/** Ordre de priorité de prise en charge : du plus urgent au décès constaté. */
export const START_ORDER: TriageColor[] = ["red", "yellow", "green", "black"];

/**
 * `fill` : l'aplat. `on` : l'encre lisible posée dessus (contraste vérifié pour
 * un grand chiffre). `edge` : un liseré détache l'aplat de la surface sans le
 * déteindre — le noir se confond avec une surface sombre, le jaune avec une
 * surface claire.
 */
export const START: Record<TriageColor, { fill: string; on: string; edge: string }> = {
  red: { fill: "bg-danger-600", on: "text-white", edge: "" },
  yellow: { fill: "bg-yellow-400", on: "text-neutral-950", edge: "ring-1 ring-inset ring-yellow-600/70 dark:ring-0" },
  green: { fill: "bg-emerald-600", on: "text-white", edge: "" },
  black: { fill: "bg-neutral-950", on: "text-white", edge: "dark:ring-1 dark:ring-inset dark:ring-white/40" },
};
