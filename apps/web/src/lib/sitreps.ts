// ============================================================================
// ARGOS — comptes rendus de situation (SITREP) côté écran
//
// Un compte rendu est publié par le responsable d'une entité (hôpital, unité,
// abri, site mortuaire) via `POST /sitreps` ; il est numéroté et immuable. Ce
// module ne fait que le présenter : référence, horodatage.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { formatDateTime } from "@/lib/i18n/format";

/** Compte rendu tel que `/sitreps` le renvoie (contrat OpenAPI). */
export type Sitrep = components["schemas"]["SitrepView"];

/** Référence affichée : « SITREP-007 ». */
export function sitrepRef(s: Pick<Sitrep, "number">): string {
  return `SITREP-${String(s.number).padStart(3, "0")}`;
}

/** Date et heure de publication ; la chaîne brute si elle n'est pas une date. */
export function sitrepPublished(s: Pick<Sitrep, "publishedAt">): string {
  const d = new Date(s.publishedAt);
  if (Number.isNaN(d.getTime())) return s.publishedAt || "—";
  return formatDateTime(d);
}
