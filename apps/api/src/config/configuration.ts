// Configuration typée chargée depuis l'environnement (12-factor).
export type AuthMode = "keycloak" | "dev";
export type DbDriver = "memory" | "postgres";

export interface AppConfig {
  port: number;
  nodeEnv: string;
  authMode: AuthMode;
  devSecret: string;
  /**
   * `POST /auth/dev-token` (jeton pour n'importe quel compte et n'importe quel
   * rôle, SANS mot de passe) est-il servi ? Jamais en production : la station
   * déployée tourne en `AUTH_MODE=dev` pour ses comptes gérés, et la route
   * ferait de quiconque la joint un super administrateur.
   */
  devTokenEnabled: boolean;
  keycloak: { issuer: string; audience: string; jwksUri: string };
  corsOrigins: string[];
  dbDriver: DbDriver;
  databaseUrl: string;
  /** Clé de la Google Flood Forecasting API (Flood Hub) ; vide = flux des crues indisponible (ADR 0010). */
  floodApiKey: string;
}

/** Secret de développement par défaut — refusé en production. */
export const DEFAULT_DEV_SECRET = "argos-dev-secret-change-me";

/** Longueur minimale du secret de signature des jetons en production. */
const MIN_PRODUCTION_SECRET_LENGTH = 32;

/**
 * En production, les jetons des comptes gérés sont signés avec
 * `AUTH_DEV_SECRET` : un secret par défaut, recopié de l'exemple ou trop court
 * permettrait de fabriquer des jetons valides. Le processus refuse de démarrer
 * plutôt que de servir avec.
 */
function assertProductionSecret(nodeEnv: string, authMode: AuthMode, secret: string): void {
  if (nodeEnv !== "production" || authMode !== "dev") return;
  const placeholder = secret === DEFAULT_DEV_SECRET || /CHANGER-MOI|change-me/i.test(secret);
  if (placeholder || secret.length < MIN_PRODUCTION_SECRET_LENGTH) {
    throw new Error(
      `AUTH_DEV_SECRET doit être un secret aléatoire d'au moins ${MIN_PRODUCTION_SECRET_LENGTH} caractères en production ` +
        "(valeur absente, par défaut ou recopiée de l'exemple). Générer : openssl rand -base64 48",
    );
  }
}

export default function configuration(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? "development";
  // Mode d'authentification : Keycloak (RS256/JWKS) en production, mode dev
  // (HS256 + secret local) sinon — pour tester sans dépendre du serveur Keycloak.
  const authMode = (process.env.AUTH_MODE as AuthMode) ?? (nodeEnv === "production" ? "keycloak" : "dev");
  const issuer = process.env.KEYCLOAK_ISSUER ?? "http://localhost:8080/realms/argos";
  const devSecret = process.env.AUTH_DEV_SECRET ?? DEFAULT_DEV_SECRET;
  assertProductionSecret(nodeEnv, authMode, devSecret);
  return {
    port: parseInt(process.env.PORT ?? "3005", 10),
    nodeEnv,
    authMode,
    devSecret,
    devTokenEnabled: authMode === "dev" && nodeEnv !== "production",
    keycloak: {
      issuer,
      audience: process.env.KEYCLOAK_AUDIENCE ?? "argos-api",
      jwksUri: `${issuer}/protocol/openid-connect/certs`,
    },
    corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3004,http://127.0.0.1:3004,http://localhost:3100").split(","),
    // Persistance : in-memory par défaut (Phase 0, sans base) ; postgres pour la
    // couche Drizzle réelle (voir infra/compose + src/db/schema.ts).
    dbDriver: (process.env.DB_DRIVER as DbDriver) ?? "memory",
    databaseUrl: process.env.DATABASE_URL ?? "postgres://argos:change-me-strong@localhost:5432/argos",
    // Crues : la clé n'est jamais servie au navigateur — l'appel part de l'API.
    floodApiKey: process.env.FLOOD_API_KEY ?? "",
  };
}
