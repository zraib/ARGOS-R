// ============================================================================
// Écritures en base d'un registre gardé en mémoire — chaînées et regroupées.
//
// Les services qui gardent leur registre en mémoire (comptes, incidents)
// l'écrivent en base après chaque changement, sans faire attendre la requête.
// Deux règles :
//   - une seule écriture à la fois, dans l'ordre : deux écritures parallèles
//     pourraient se croiser et laisser en base l'état le plus ANCIEN ;
//   - les changements survenus pendant une écriture n'en programment qu'UNE
//     suivante, qui prend l'état le plus récent au moment où elle part.
// Une écriture qui échoue est signalée ; la suivante reprend l'état complet,
// donc rien ne reste en retard au-delà du prochain changement.
// ============================================================================

export class SerialWriter<T> {
  private pending = false;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    /** Lit l'état à écrire, au moment où l'écriture part. */
    private readonly snapshot: () => T,
    private readonly write: (snapshot: T) => Promise<void>,
    private readonly onError: (error: Error) => void,
  ) {}

  /** Programme l'écriture de l'état courant (regroupée avec celle déjà en attente). */
  schedule(): void {
    if (this.pending) return;
    this.pending = true;
    this.chain = this.chain.then(async () => {
      this.pending = false;
      try {
        await this.write(this.snapshot());
      } catch (e) {
        this.onError(e as Error);
      }
    });
  }

  /** Se résout quand les écritures déjà programmées sont terminées (tests, arrêt). */
  flushed(): Promise<void> {
    return this.chain;
  }
}
