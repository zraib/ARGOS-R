// Formes de réponse communes à plusieurs routes (voir `ContractTypes`).

/** Geste accompli, sans rien d'autre à rendre. */
export interface Ok {
  ok: true;
}

/** Une suppression : l'identifiant de ce qui a été supprimé. */
export interface Deleted {
  deleted: string;
}
