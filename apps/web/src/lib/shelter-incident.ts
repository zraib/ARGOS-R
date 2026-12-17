// ============================================================================
// IRIS — l'abri rattaché à l'incident dont il accueille les sinistrés (ADR 0036)
//
// Un abri peut servir une opération (le séisme dont il héberge les familles)
// ou n'en servir aucune (abri permanent, pré-positionné). Rattaché, il se
// propose dans la localité voisine, hors de la zone touchée : entre 3 et
// 15 km de l'incident. Le serveur tait l'incident d'un abri qu'un lecteur ne
// voit pas (`incidentElsewhere`).
// ============================================================================

/** Où proposer un abri autour de son incident : la localité voisine, entre 3 et 15 km ; à défaut, 5 km dans sa direction. */
export const SHELTER_NEAR = { minKm: 3, maxKm: 15, targetKm: 5, placesFrom: 3 } as const;

/** Les cercles tracés autour de l'incident dans la fenêtre d'ajout d'un abri. */
export const SHELTER_RINGS_KM: readonly number[] = [SHELTER_NEAR.minKm, SHELTER_NEAR.maxKm];

/** Ce qu'une fiche d'abri dit de son opération. */
export interface ShelterIncidentRef {
  incidentId?: string;
  incidentElsewhere?: boolean;
}

/** Un incident tel que l'écran le connaît : assez pour le nommer. */
export interface IncidentLite {
  id: string;
  titre: string;
  archived?: boolean;
  ll?: readonly number[] | null;
}

/** L'opération d'un abri, prête à afficher : rien, une autre opération tue, ou l'incident (titre et lien quand l'écran le connaît). */
export type ShelterOperation =
  | { kind: "none" }
  | { kind: "elsewhere" }
  | { kind: "incident"; id: string; titre?: string; href?: string };

export function shelterOperation(s: ShelterIncidentRef, incidents: readonly IncidentLite[]): ShelterOperation {
  if (s.incidentId) {
    const inc = incidents.find((i) => i.id === s.incidentId);
    return inc ? { kind: "incident", id: inc.id, titre: inc.titre, href: `/operations/incidents/${encodeURIComponent(inc.id)}` } : { kind: "incident", id: s.incidentId };
  }
  return s.incidentElsewhere ? { kind: "elsewhere" } : { kind: "none" };
}

/** Le texte court d'une opération : « INC-2616 · Séisme… », l'identifiant seul, ou le libellé donné pour les deux autres cas. */
export function shelterOperationText(op: ShelterOperation, labels: { none: string; elsewhere: string }): string {
  if (op.kind === "incident") return op.titre ? `${op.id} · ${op.titre}` : op.id;
  return op.kind === "elsewhere" ? labels.elsewhere : labels.none;
}

/**
 * Les incidents qu'une fenêtre propose : ceux en cours, plus celui de l'abri
 * s'il est archivé — un rattachement existant ne disparaît pas de la liste.
 */
export function incidentChoices<T extends IncidentLite>(incidents: readonly T[], current?: string): T[] {
  return incidents.filter((i) => !i.archived || i.id === current);
}

/**
 * Le changement de rattachement à envoyer : `undefined` s'il n'a pas bougé,
 * la chaîne vide pour détacher, l'identifiant sinon.
 */
export function incidentPatch(before: string | undefined, after: string): string | undefined {
  const a = after.trim();
  if (a === (before ?? "")) return undefined;
  return a;
}
