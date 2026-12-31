// ============================================================================
// IRIS — les réglages du monde d'exercice
//
// La même API, avec d'autres réglages : ses fichiers dans son dossier, jamais
// la base de la station ; son secret à elle ; aucun envoi d'e-mail, aucun port
// de traceur. Une variable qui ouvrirait une porte vers le réel est retirée ici.
// ============================================================================

import type { ExerciseStart } from "@/modules/exercises/domain/exercise";

/** Posée dans l'environnement du processus d'exercice, et là seulement. */
export const EXERCISE_FLAG = "IRIS_EXERCISE";

/** Vers le réel : la base, les e-mails, les boîtiers, l'identité centrale, le compte fondateur. */
const CUT = /^(DATABASE_URL|SMTP_|FMC920_|KEYCLOAK_|FOUNDER_INITIAL_CODE$|SEED_DEMO_|STATE_SNAPSHOT$|DEV_PERSIST$|AUTH_|PORT$)/;

export function exerciseEnv(env: NodeJS.ProcessEnv, world: { id: string; dir: string; secret: string; start: ExerciseStart }): NodeJS.ProcessEnv {
  const kept = Object.fromEntries(Object.entries(env).filter(([k]) => !CUT.test(k)));
  return {
    ...kept,
    [EXERCISE_FLAG]: world.id,
    AUTH_MODE: "dev",
    AUTH_DEV_SECRET: world.secret,
    DB_DRIVER: "memory",
    STATE_SNAPSHOT: "on",
    DEV_DATA_DIR: world.dir,
    ARGOS_ATTACHMENTS_DIR: `${world.dir}/attachments`,
    SEED_DEMO_DATA: world.start === "sample" ? "on" : "off",
    SEED_DEMO_ACCOUNTS: "off",
  };
}

/** Ce processus sert-il un exercice ? */
export const servesExercise = (env: NodeJS.ProcessEnv = process.env): boolean => !!env[EXERCISE_FLAG];
