/** Entrée du journal d'audit, chaînée à la précédente par son hash. */
export interface AuditEntry {
  /** Rang dans la chaîne (à partir de 1). */
  seq: number;
  /** Horodatage (ISO 8601). */
  ts: string;
  /** Compte auteur du geste. */
  actor: string;
  /** Rôle actif de l'auteur. */
  role: string;
  /** Méthode HTTP du geste. */
  method: string;
  /** Route appelée. */
  path: string;
  /** Code de statut HTTP de la réponse. */
  status?: number;
  /** Hash de l'entrée précédente (zéros pour la première). */
  prevHash: string;
  /** Hash SHA-256 de cette entrée. */
  hash: string;
  /** Détails libres posés par la route (ce qui a été demandé, ce qui a changé). */
  meta?: Record<string, unknown>;
}

export interface AuditInput {
  actor: string;
  role: string;
  method: string;
  path: string;
  status?: number;
  meta?: Record<string, unknown>;
}

/** Dépôt du journal d'audit (append-only). Implémentations : in-memory, Drizzle. */
export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>;
  /** Les plus récentes d'abord. */
  list(limit: number): Promise<AuditEntry[]>;
  /** Toutes, ordonnées par seq croissant (pour la vérification de chaîne). */
  all(): Promise<AuditEntry[]>;
  lastHash(): Promise<string | null>;
  count(): Promise<number>;
}

export const AUDIT_REPOSITORY = "AUDIT_REPOSITORY";
