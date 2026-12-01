// ============================================================================
// ARGOS — types et libellés du Répartiteur (MASTER_PLAN §6.16)
// La file de dispatching et les mouvements de transport viennent de l'API
// (`/dispatch/queue`, `/dispatch/movements`) ; ce fichier n'en garde que les types.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

export type QueueKind = "logistics" | "evac" | "shelter";
export type Urgency = "urgent" | "high" | "medium";

/** Besoin entrant de la file de dispatching (contrat OpenAPI). */
export type QueueItem = components["schemas"]["QueueItem"];

export const KIND_LABEL: Record<QueueKind, string> = {
  logistics: "Logistique",
  evac: "Évacuation sanitaire",
  shelter: "Abris",
};

/** Mouvement de transport en cours (contrat OpenAPI). */
export type TransportMovement = components["schemas"]["TransportMovement"];
