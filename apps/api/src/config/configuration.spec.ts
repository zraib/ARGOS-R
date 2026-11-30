import configuration from "@/config/configuration";

// ============================================================================
// La station déployée tourne en NODE_ENV=production + AUTH_MODE=dev (comptes
// gérés, jetons HS256). Deux garde-fous : la route dev-token n'y est jamais
// servie, et le processus refuse de partir avec un secret de signature faible.
// ============================================================================

describe("configuration — garde-fous de production", () => {
  const saved = { ...process.env };
  const LONG_SECRET = "q8VnF3tYk2Lw9Rz0Hc6Bx4Pm1Js7Ud5Ea8Gi2Ko0Nt3";

  afterEach(() => {
    process.env = { ...saved };
  });

  const withEnv = (env: Record<string, string | undefined>) => {
    process.env = { ...saved };
    for (const [k, v] of Object.entries(env)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    return configuration();
  };

  it("production + mode dev : dev-token coupé, secret fort accepté", () => {
    const c = withEnv({ NODE_ENV: "production", AUTH_MODE: "dev", AUTH_DEV_SECRET: LONG_SECRET });
    expect(c.devTokenEnabled).toBe(false);
    expect(c.devSecret).toBe(LONG_SECRET);
  });

  it.each([
    ["absent (valeur par défaut)", undefined],
    ["recopié de .env.example", "CHANGER-MOI-secret-long-aleatoire"],
    ["contenant change-me", "please-change-me-before-going-live-0123456789"],
    ["trop court", "s3cr3t-court"],
  ])("production + mode dev : refuse un secret %s", (_label, secret) => {
    expect(() => withEnv({ NODE_ENV: "production", AUTH_MODE: "dev", AUTH_DEV_SECRET: secret })).toThrow(/AUTH_DEV_SECRET/);
  });

  it("développement et tests : dev-token servi, secret par défaut toléré", () => {
    expect(withEnv({ NODE_ENV: "development", AUTH_MODE: "dev", AUTH_DEV_SECRET: undefined }).devTokenEnabled).toBe(true);
    expect(withEnv({ NODE_ENV: "test", AUTH_MODE: "dev", AUTH_DEV_SECRET: undefined }).devTokenEnabled).toBe(true);
  });

  it("Keycloak : pas de dev-token et pas d'exigence sur le secret HS256", () => {
    const c = withEnv({ NODE_ENV: "production", AUTH_MODE: "keycloak", AUTH_DEV_SECRET: undefined });
    expect(c.devTokenEnabled).toBe(false);
  });
});
