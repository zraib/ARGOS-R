import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import { AuditDrizzleRepository } from "@/modules/audit/audit.drizzle.repository";
import { AuditService } from "@/modules/audit/audit.service";

// Le journal sur PostgreSQL, joué dès qu'une base de test est désignée (la CI en fournit une).
const url = process.env.ARGOS_TEST_DATABASE_URL;
const pool = url ? new Pool({ connectionString: url }) : null;

(pool ? describe : describe.skip)("Le journal d'audit en base", () => {
  const db = pool && (drizzle(pool, { schema }) as Db);
  beforeEach(() => db!.execute(sql`truncate audit_log`));
  afterAll(async () => {
    await db!.execute(sql`truncate audit_log`);
    await pool!.end();
  });

  it("reste intègre quand la base range autrement les détails d'un geste", async () => {
    const audit = new AuditService(new AuditDrizzleRepository(db!));
    await audit.record({ actor: "a.berrami", role: "coia", method: "POST", path: "/api/incidents/INC-1/deployments", status: 201, meta: { deployed: "m.kettani", onto: "INC-1", withdrawnFrom: undefined, changed: true } });
    await audit.record({ actor: "h.alami", role: "admin", method: "PATCH", path: "/api/users/1", status: 200 });
    expect(await audit.verify()).toEqual({ valid: true, count: 2 });
  });
});
