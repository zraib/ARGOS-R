import { Global, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Db } from "@/db/client";
import { connectDatabase } from "@/db/connect";
import type { DbDriver } from "@/config/configuration";
import { describeStatePersistence, flushDevState, stateInDatabase } from "@/common/dev-store";

/** Jeton d'injection du client Drizzle (null en mode in-memory). */
export const DRIZZLE = "DRIZZLE";

/**
 * Fournit le client Drizzle globalement. En `DB_DRIVER=memory`, la valeur est
 * `null` : aucune connexion Postgres n'est ouverte, l'API tourne sans base.
 */
@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE,
      inject: [ConfigService],
      useFactory: async (config: ConfigService): Promise<Db | null> => {
        const log = new Logger("Database");
        if (config.get<DbDriver>("dbDriver") !== "postgres") {
          log.log(`DB_DRIVER=memory — dépôts en mémoire ; ${describeStatePersistence()}`);
          return null;
        }
        // Ouverte, vérifiée et migrée au démarrage (`main.ts`) ; le même client
        // est servi ici. Une base injoignable fait échouer le démarrage.
        const { db, migrationsFolder } = await connectDatabase(config.get<string>("databaseUrl") as string);
        if (migrationsFolder) log.log(`Migrations Drizzle appliquées depuis ${migrationsFolder}`);
        else log.warn("Dossier de migrations Drizzle introuvable : schéma supposé à jour (npm run db:migrate)");
        if (!stateInDatabase()) {
          // Application montée sans passer par `main.ts` (tests, outillage) :
          // l'état des modules n'a pas été relu de la base.
          log.warn("État des modules non relu de la base avant le démarrage : il reste en mémoire et en fichiers JSON.");
        }
        log.log(`DB_DRIVER=postgres — connexion vérifiée ; tables : comptes, incidents, audit, drapeaux, bons de travail ; ${describeStatePersistence()}`);
        return db;
      },
    },
  ],
  exports: [DRIZZLE],
})
export class DatabaseModule implements OnApplicationShutdown {
  /**
   * Arrêt propre (SIGTERM de `docker compose stop`) : l'état des modules en
   * attente d'écriture est enregistré (base et fichiers) avant la sortie, au
   * lieu d'être perdu avec le minuteur de 150 ms.
   */
  async onApplicationShutdown(): Promise<void> {
    await flushDevState();
  }
}
