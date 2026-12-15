// ============================================================================
// IRIS — horodatage d'une ligne écrite par le serveur
//
// Le fil d'événements, les sous-incidents et les messages ne portaient qu'une
// heure « HH:MM », écrite à l'heure du SERVEUR : l'événement de la veille se
// lisait comme celui du jour, et un serveur réglé en UTC décalait tout. `at`
// est l'instant exact ; chaque poste l'affiche à son heure, avec le jour quand
// ce n'est pas aujourd'hui. `time` reste écrit pour les lignes et les clients
// qui ne connaissent que lui.
// ============================================================================

export interface Stamp {
  /** Instant ISO. */
  at: string;
  /** « HH:MM », à l'heure du serveur. */
  time: string;
}

export function stamp(d: Date = new Date()): Stamp {
  return { at: d.toISOString(), time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` };
}

/**
 * Instant de la déclaration d'un incident ou d'un sous-incident, en
 * millisecondes. `null` quand seule une heure sans jour est connue : la
 * rattacher à aujourd'hui serait une invention.
 */
export function declaredMs(i: { createdAt?: string; time?: string }): number | null {
  for (const v of [i.createdAt, i.time]) {
    if (!v || !/^\d{4}-\d{2}-\d{2}/.test(v)) continue;
    const ms = Date.parse(v);
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}
