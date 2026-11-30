// Bascules au niveau du déploiement. En production, elles proviennent du
// service de feature flags (MASTER_PLAN §6.15) ; pour le prototype, statiques.

/**
 * La simulation d'activité invente des événements dans le fil et fait avancer
 * les convois sans que le serveur le dise. Sur un poste de commandement réel,
 * un opérateur ne doit jamais lire un événement fabriqué : elle est donc
 * COUPÉE dans une construction de production, sauf démonstration explicite
 * (`NEXT_PUBLIC_DEMO_SIM=on`, figé à la construction). En développement, elle
 * reste active sauf `NEXT_PUBLIC_DEMO_SIM=off`.
 */
export function liveSimEnabled(env: { NODE_ENV?: string; NEXT_PUBLIC_DEMO_SIM?: string }): boolean {
  const choice = (env.NEXT_PUBLIC_DEMO_SIM ?? "").trim().toLowerCase();
  if (choice === "on") return true;
  if (choice === "off") return false;
  return env.NODE_ENV !== "production";
}

/** Simulation d'activité en direct (fil d'événements + convois en mouvement). */
// Accès littéraux : Next ne remplace `process.env.NEXT_PUBLIC_*` que sous cette forme.
export const LIVE_SIM = liveSimEnabled({ NODE_ENV: process.env.NODE_ENV, NEXT_PUBLIC_DEMO_SIM: process.env.NEXT_PUBLIC_DEMO_SIM });

/** Période du tick de simulation en ms. */
export const SIM_INTERVAL = 2500;
