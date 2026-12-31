import { exerciseEnv, servesExercise } from "@/modules/exercises/infrastructure/exercise-env";

describe("Réglages du monde d'exercice", () => {
  const world = { id: "EX-1", dir: "/data/exercices/ex-1", secret: "tiré-au-hasard", start: "means" as const };
  const real = {
    NODE_ENV: "production",
    PATH: "/usr/bin",
    LLM_BASE_URL: "http://127.0.0.1:11434",
    PORT: "3005",
    DATABASE_URL: "postgres://station",
    DB_DRIVER: "postgres",
    AUTH_MODE: "keycloak",
    AUTH_DEV_SECRET: "secret du réel",
    AUTH_LOCAL_LOGIN: "on",
    KEYCLOAK_ISSUER: "https://sso",
    SMTP_URL: "smtp://relais",
    FMC920_PORT: "5027",
    FOUNDER_INITIAL_CODE: "ABCD",
    SEED_DEMO_DATA: "on",
    DEV_DATA_DIR: "/data",
  };

  it("coupe tout ce qui mène au réel et garde le reste", () => {
    const env = exerciseEnv(real, world);
    expect(JSON.stringify(env)).not.toMatch(/postgres|secret du réel|sso|relais|5027|ABCD|3005/);
    expect(env).toMatchObject({ PATH: "/usr/bin", LLM_BASE_URL: "http://127.0.0.1:11434", IRIS_EXERCISE: "EX-1", AUTH_MODE: "dev", AUTH_DEV_SECRET: "tiré-au-hasard", DB_DRIVER: "memory", DEV_DATA_DIR: "/data/exercices/ex-1", SEED_DEMO_DATA: "off" });
    expect(servesExercise(env)).toBe(true);
    expect(servesExercise(real)).toBe(false);
  });

  it("la situation de démonstration ne se charge que si on l'a choisie", () => {
    expect(exerciseEnv(real, { ...world, start: "sample" }).SEED_DEMO_DATA).toBe("on");
  });
});
