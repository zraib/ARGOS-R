import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { ApiReturns } from "@/common/decorators/api-returns.decorator";
import { Public } from "@/common/decorators/public.decorator";
import type { AppConfig, DbDriver } from "@/config/configuration";
import { stateInDatabase } from "@/common/dev-store";

/** Les modules qui ont leurs tables (Drizzle) : en base dès que DB_DRIVER=postgres. */
const MODULES_TABLES = ["audit", "flags", "orders", "iam"] as const;
/**
 * Les modules dont l'état est une ligne de `state_snapshots` (voir
 * `common/dev-store.ts`) : en base quand elle a été branchée au démarrage. Le
 * domaine y figure pour ses unités, hôpitaux, abris, morgues… ; ses incidents
 * ont leurs tables. Le tableau de bord d'incident et le NRBC ne gardent rien :
 * ils calculent à partir des autres.
 */
const MODULES_ETAT = ["domain", "missions", "tracking", "aviation", "realtime"] as const;

/** Ce qui persiste, et où : le pilote de base et le stockage effectif de chaque module. */
export interface PersistenceReport {
  driver: DbDriver;
  /** Module → stockage effectif. */
  modules: Record<string, "postgres" | "memory">;
}

/** Sonde de vivacité de l'API. */
export interface HealthStatus {
  status: "ok";
  service: string;
  /** Heure du serveur (ISO 8601). */
  ts: string;
  /** Temps écoulé depuis le démarrage, en secondes. */
  uptime: number;
  persistence: PersistenceReport;
}

/**
 * Ce qui persiste, et où — DIT par l'API plutôt que supposé. Un auditeur ou un
 * exploitant lit ici, sans ouvrir le code, ce qui est en base et ce qui ne vit
 * qu'en mémoire (registre R-1).
 */
export function persistenceReport(driver: DbDriver, stateInDb = stateInDatabase()): PersistenceReport {
  const modules: Record<string, "postgres" | "memory"> = {};
  for (const m of MODULES_TABLES) modules[m] = driver === "postgres" ? "postgres" : "memory";
  for (const m of MODULES_ETAT) modules[m] = driver === "postgres" && stateInDb ? "postgres" : "memory";
  return { driver, modules };
}

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  @Public()
  @Get()
  @ApiReturns("HealthStatus")
  @ApiOperation({ summary: "Sonde de vivacité (publique)" })
  check(): HealthStatus {
    return {
      status: "ok",
      service: "argos-api",
      ts: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      persistence: persistenceReport(this.config.get("dbDriver", { infer: true })),
    };
  }
}
