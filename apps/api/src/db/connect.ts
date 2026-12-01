import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb, type Db } from "@/db/client";

/**
 * Dossier des migrations Drizzle (`apps/api/drizzle`). Cherché à côté du code
 * compilé (`dist/db` → `../../drizzle`) puis dans le répertoire courant : le
 * même binaire sert en développement (`nest start`) et dans l'image Docker,
 * où le dossier est copié à la racine de l'application.
 */
function findMigrationsFolder(): string | null {
  for (const candidate of [resolve(__dirname, "..", "..", "drizzle"), resolve(process.cwd(), "drizzle")]) {
    if (existsSync(resolve(candidate, "meta", "_journal.json"))) return candidate;
  }
  return null;
}

export interface ConnectedDb {
  db: Db;
  /** Dossier d'où les migrations ont été appliquées, ou `null` s'il est introuvable. */
  migrationsFolder: string | null;
}

async function open(url: string): Promise<ConnectedDb> {
  const db = createDb(url);
  // ÉCHOUER AU DÉMARRAGE, PAS À LA PREMIÈRE REQUÊTE. Une base injoignable
  // découverte sur un 500 en pleine conduite est le pire moment ; ici le
  // processus refuse de partir et dit pourquoi, sans jamais imprimer le mot de
  // passe de l'URL de connexion.
  try {
    await db.execute(sql`select 1`);
  } catch (e) {
    const hote = url.replace(/\/\/[^@]*@/, "//");
    throw new Error(`Base PostgreSQL injoignable (${hote}) : ${(e as Error).message}. Vérifier DATABASE_URL ou repasser DB_DRIVER=memory.`);
  }
  // MIGRATIONS AU DÉMARRAGE. Le schéma est versionné dans `drizzle/` ;
  // l'appliquer ici rend le déploiement reproductible d'un seul
  // `docker compose up`, sans étape manuelle qu'on oublie sur la station.
  // Idempotent : Drizzle tient un journal des migrations déjà passées.
  const migrationsFolder = findMigrationsFolder();
  if (migrationsFolder) await migrate(db, { migrationsFolder });
  return { db, migrationsFolder };
}

let shared: { url: string; ready: Promise<ConnectedDb> } | null = null;

/**
 * La base du processus : ouverte, vérifiée et migrée UNE fois, puis partagée.
 *
 * Deux appelants : le démarrage (`main.ts`), qui relit l'état des modules
 * avant que Nest ne construise le moindre service, et le module de base
 * (`DRIZZLE`), qui sert les dépôts. Ils reçoivent le même client.
 */
export function connectDatabase(url: string): Promise<ConnectedDb> {
  if (shared?.url === url) return shared.ready;
  const ready = open(url);
  shared = { url, ready };
  // Un échec ne reste pas en mémoire : un nouvel essai rouvre la base.
  ready.catch(() => {
    if (shared?.ready === ready) shared = null;
  });
  return ready;
}
