import type { Incident, IncidentPost, IncidentVictim } from "@/modules/domain/domain.types";

// ============================================================================
// Où vivent les incidents — le port, et ce qu'il garde.
//
// `DomainService` reste la seule autorité sur les incidents (règles, bilan,
// cascades) et les garde en mémoire pour répondre sans attendre. Le port ne
// fait que RELIRE les incidents au démarrage et les ÉCRIRE après chaque
// changement, comme pour les comptes (`iam.store.ts`).
//
//   - sans magasin (DB_DRIVER=memory) : l'instantané JSON `domain.json` ;
//   - `DrizzleIncidentsStore` (DB_DRIVER=postgres) : tables `incidents`,
//     `incident_victims`, `incident_posts` et `domain_settings`.
//
// Ce qui suit l'incident dans le magasin : ses sous-incidents (dans sa fiche),
// ses victimes nommées et les postes posés sur sa carte.
// ============================================================================

export interface IncidentsSnapshot {
  /** Version du jeu de démonstration avec laquelle ces incidents ont été écrits. */
  seedVersion: number;
  incidents: Incident[];
  victims: IncidentVictim[];
  posts: IncidentPost[];
}

export interface IncidentsStore {
  /** Les incidents enregistrés, ou `null` si le magasin n'a jamais été écrit (station neuve, ou pas encore migrée). */
  load(): Promise<IncidentsSnapshot | null>;
  /** Remplace ce qui est enregistré par cet état, d'un bloc : tout ou rien. */
  save(snapshot: IncidentsSnapshot): Promise<void>;
}

/** Jeton d'injection du magasin (absent en DB_DRIVER=memory). */
export const INCIDENTS_STORE = "INCIDENTS_STORE";
