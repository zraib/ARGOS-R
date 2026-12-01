import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import type { Db } from "@/db/client";

// ============================================================================
// L'état des modules sans table à eux, en base (DB_DRIVER=postgres).
//
// Ce que ces tests verrouillent : au premier démarrage, ce que les fichiers
// JSON tenaient passe en base ; ensuite la base fait foi, même si un fichier
// dit autre chose ; une écriture arrive en base (et en copie de secours si
// STATE_SNAPSHOT=on) ; une écriture refusée par la base est retentée, pas
// perdue. Joués sur PostgreSQL dès qu'une base de test est désignée
// (`ARGOS_TEST_DATABASE_URL`) ; la CI en fournit une.
// ============================================================================

const url = process.env.ARGOS_TEST_DATABASE_URL;
const pool = url ? new Pool({ connectionString: url }) : null;
const db = pool ? (drizzle(pool, { schema }) as Db) : null;

type Store = typeof import("@/common/dev-store");

/** Un « démarrage » : le module relu à neuf avec ces réglages, puis branché sur la base. */
async function boot(env: { snapshot: "on" | "off"; dir: string }, client: Db = db as Db): Promise<{ store: Store; report: { restored: string[]; imported: string[] } }> {
  process.env.STATE_SNAPSHOT = env.snapshot;
  process.env.DEV_DATA_DIR = env.dir;
  jest.resetModules();
  // Le module relu à neuf a son propre Logger : c'est lui qu'on fait taire.
  const { Logger: FreshLogger } = require("@nestjs/common") as typeof import("@nestjs/common");
  jest.spyOn(FreshLogger.prototype, "error").mockImplementation(() => undefined);
  jest.spyOn(FreshLogger.prototype, "log").mockImplementation(() => undefined);
  const store = require("@/common/dev-store") as Store;
  const report = await store.useDatabaseForState(client);
  return { store, report };
}

async function row(name: string): Promise<unknown> {
  const [r] = await (db as Db).select().from(schema.stateSnapshots).where(eq(schema.stateSnapshots.name, name));
  return r?.data;
}

(db ? describe : describe.skip)("État des modules en base", () => {
  const saved = { ...process.env };
  let dir: string;

  afterAll(async () => {
    process.env = { ...saved };
    jest.restoreAllMocks();
    await pool?.end();
  });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "argos-state-db-"));
    await (db as Db).execute(sql`truncate state_snapshots`);
  });

  it("premier démarrage : les fichiers JSON passent en base, et restent en place", async () => {
    writeFileSync(join(dir, "domain.json"), JSON.stringify({ units: ["U1"] }), "utf8");
    writeFileSync(join(dir, "sitreps.json"), JSON.stringify([{ id: "S1" }]), "utf8");
    writeFileSync(join(dir, "domain.json.bak"), "{}", "utf8");

    const { store, report } = await boot({ snapshot: "on", dir });

    expect(report).toEqual({ restored: [], imported: ["domain", "sitreps"] });
    expect(store.stateInDatabase()).toBe(true);
    expect(store.loadDevState("domain", null)).toEqual({ units: ["U1"] });
    expect(await row("domain")).toEqual({ units: ["U1"] });
    expect(await row("sitreps")).toEqual([{ id: "S1" }]);
    expect(existsSync(join(dir, "domain.json"))).toBe(true);
    expect(store.describeStatePersistence()).toContain("repris des fichiers JSON : domain, sitreps");
  });

  it("ensuite la base fait foi : un fichier différent n'est plus relu", async () => {
    writeFileSync(join(dir, "domain.json"), JSON.stringify({ units: ["U1"] }), "utf8");
    await boot({ snapshot: "on", dir });
    writeFileSync(join(dir, "domain.json"), JSON.stringify({ units: ["ANCIEN"] }), "utf8");

    const { store, report } = await boot({ snapshot: "on", dir });

    expect(report).toEqual({ restored: ["domain"], imported: [] });
    expect(store.loadDevState("domain", null)).toEqual({ units: ["U1"] });
  });

  it("une écriture arrive en base, avec la copie de secours en fichier quand STATE_SNAPSHOT=on", async () => {
    const { store } = await boot({ snapshot: "on", dir });
    store.saveDevState("missions", [{ id: "M1" }]);
    store.saveDevState("missions", [{ id: "M1" }, { id: "M2" }]);
    await store.flushDevState();

    expect(await row("missions")).toEqual([{ id: "M1" }, { id: "M2" }]);
    expect(JSON.parse(readFileSync(join(dir, "missions.json"), "utf8"))).toEqual([{ id: "M1" }, { id: "M2" }]);

    // « Redémarrage » : relu de la base.
    const { store: apres } = await boot({ snapshot: "on", dir });
    expect(apres.loadDevState("missions", [])).toEqual([{ id: "M1" }, { id: "M2" }]);
  });

  it("STATE_SNAPSHOT=off : la base seule — aucun fichier lu ni écrit", async () => {
    writeFileSync(join(dir, "comms.json"), JSON.stringify({ messages: ["fichier"] }), "utf8");
    const { store, report } = await boot({ snapshot: "off", dir });

    expect(report.imported).toEqual([]);
    expect(store.loadDevState("comms", { messages: [] })).toEqual({ messages: [] });

    store.saveDevState("alert-level", 2);
    await store.flushDevState();
    expect(await row("alert-level")).toBe(2);
    expect(existsSync(join(dir, "alert-level.json"))).toBe(false);
  });

  it("chaque lecture est une copie : modifier ce qu'on a lu ne touche pas l'état enregistré", async () => {
    const { store } = await boot({ snapshot: "off", dir });
    store.saveDevState("tracking", { trackers: [{ id: "T1" }] });
    await store.flushDevState();

    const lu = store.loadDevState<{ trackers: { id: string }[] }>("tracking", { trackers: [] });
    lu.trackers.push({ id: "INTRUS" });
    expect(store.loadDevState("tracking", { trackers: [] })).toEqual({ trackers: [{ id: "T1" }] });
  });

  it("une écriture refusée par la base est retentée, pas perdue", async () => {
    let refuse = true;
    // La base refuse une fois l'écriture, puis l'accepte.
    const flaky = new Proxy(db as Db, {
      get(target, prop, receiver) {
        if (prop === "insert" && refuse) {
          refuse = false;
          return () => ({ values: () => ({ onConflictDoUpdate: () => Promise.reject(new Error("base injoignable")) }) });
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    const { store } = await boot({ snapshot: "off", dir }, flaky);

    store.saveDevState("notices", { compteur: 1 });
    await store.flushDevState();
    expect(await row("notices")).toBeUndefined();

    // L'arrêt (ou le nouvel essai programmé) écrit l'état le plus récent.
    await store.flushDevState();
    expect(await row("notices")).toEqual({ compteur: 1 });
  });
});
