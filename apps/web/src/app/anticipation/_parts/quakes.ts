// Aides de présentation des séismes, partagées par la veille et la sismologie.

/**
 * Échelle de magnitude : quatre classes, du mineur au fort. La pastille écrit
 * toujours la magnitude — la teinte ne fait que la ranger, et la légende de
 * l'écran Sismologie nomme chaque classe.
 */
export const MAG_SCALE = [
  { key: "mag_minor", min: Number.NEGATIVE_INFINITY, range: "< 3", cls: "bg-surface-3 text-fg-2" },
  { key: "mag_light", min: 3, range: "≥ 3", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-400" },
  { key: "mag_moderate", min: 4, range: "≥ 4", cls: "bg-orange-500/15 text-orange-800 dark:text-orange-400" },
  { key: "mag_strong", min: 5, range: "≥ 5", cls: "bg-danger-600 text-white" },
] as const;

/** Séismes des dernières 24 heures : le même compte dans l'accueil, la veille et la sismologie. */
export function quakesLast24h<Q extends { time: string }>(quakes: readonly Q[], now = Date.now()): Q[] {
  return quakes.filter((q) => now - Date.parse(q.time) <= 24 * 3600 * 1000);
}

/** Classes de la pastille d'une magnitude : plus elle est forte, plus la teinte alerte. */
export function magClass(m: number): string {
  let cls: string = MAG_SCALE[0].cls;
  for (const s of MAG_SCALE) if (m >= s.min) cls = s.cls;
  return cls;
}

/** Date/heure UTC compacte JJ/MM HH:MM. */
export function fmtUTC(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
