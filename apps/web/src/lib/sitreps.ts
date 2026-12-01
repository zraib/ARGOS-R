// ============================================================================
// ARGOS — comptes rendus de situation (SITREP) côté écran
//
// Un compte rendu est publié par le responsable d'une entité (hôpital, unité,
// abri, site mortuaire) via `POST /sitreps` ; il est numéroté et immuable. Ce
// module ne fait que le présenter : nom de l'entité, référence, horodatage.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

/** Compte rendu tel que `/sitreps` le renvoie (contrat OpenAPI). */
export type Sitrep = components["schemas"]["Sitrep"];

interface Named {
  id: string;
  nom: string;
}

/** Les entités connues du poste, pour nommer celle qui a rendu compte. */
export interface SitrepEntities {
  hospitals: Named[];
  units: Named[];
  shelters: Named[];
  morgues: Named[];
}

/** Nom lisible de l'entité ; son identifiant quand le poste ne la connaît pas. */
export function sitrepEntityName(s: Pick<Sitrep, "entityKind" | "entityId">, e: SitrepEntities): string {
  const list =
    s.entityKind === "hospital" ? e.hospitals
    : s.entityKind === "unit" ? e.units
    : s.entityKind === "shelter" ? e.shelters
    : e.morgues;
  return list.find((x) => x.id === s.entityId)?.nom ?? s.entityId;
}

/** Référence affichée : « SITREP-007 ». */
export function sitrepRef(s: Pick<Sitrep, "number">): string {
  return `SITREP-${String(s.number).padStart(3, "0")}`;
}

/** Date et heure de publication ; la chaîne brute si elle n'est pas une date. */
export function sitrepPublished(s: Pick<Sitrep, "publishedAt">): string {
  const d = new Date(s.publishedAt);
  if (Number.isNaN(d.getTime())) return s.publishedAt || "—";
  return d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}
