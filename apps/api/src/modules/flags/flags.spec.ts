import "reflect-metadata";
import { INestApplication, NotFoundException, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import request from "supertest";
import { AppModule } from "@/app.module";
import * as schema from "@/db/schema";
import { featureFlags } from "@/db/schema";
import { FlagsDrizzleRepository } from "@/modules/flags/flags.drizzle.repository";
import { FlagsMemoryRepository } from "@/modules/flags/flags.memory.repository";
import { DEFAULT_FLAGS, isFlagKey, withDefaults, type FlagsRepository } from "@/modules/flags/flags.repository";
import { ROLES } from "@/shared/permissions";

// ============================================================================
// Interrupteurs de module — qui les lit, qui les bascule, quelles clés existent.
//
// Un module coupé dans Paramètres l'est pour TOUS les rôles : chaque poste doit
// donc pouvoir lire la matrice, sans quoi il garde le module ouvert. Seule
// l'écriture reste réservée (`settings:update`). Les clés admises sont celles
// de `DEFAULT_FLAGS` — les mêmes que les interrupteurs de l'écran.
// ============================================================================

describe("Interrupteurs de module — lecture par tous, écriture réservée", () => {
  let app: INestApplication;
  const base = () => request(app.getHttpServer());

  const token = async (username: string, role: string): Promise<string> => {
    const res = await base().post("/api/auth/dev-token").send({ username, role }).expect(201);
    return res.body.access_token as string;
  };
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    process.env.AUTH_MODE = "dev";
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("sans session, la matrice n'est pas servie (401)", async () => {
    await base().get("/api/flags").expect(401);
  });

  it("chacun des quinze rôles lit la matrice (200), avec tous les modules pilotables", async () => {
    for (const role of ROLES) {
      const res = await base().get("/api/flags").set(auth(await token(`lecteur.${role}`, role))).expect(200);
      expect(Object.keys(res.body).sort()).toEqual(Object.keys(DEFAULT_FLAGS).sort());
    }
  });

  it("un module coupé par le Super Administrateur l'est aussi pour une équipe opérations", async () => {
    const su = await token("m.zraib", "superadmin");
    const bleue = await token("y.tazi", "pct_operations");
    expect((await base().get("/api/flags").set(auth(bleue)).expect(200)).body.triage).toBe(true);
    await base().patch("/api/flags/triage").set(auth(su)).send({ enabled: false }).expect(200);
    expect((await base().get("/api/flags").set(auth(bleue)).expect(200)).body.triage).toBe(false);
    await base().patch("/api/flags/triage").set(auth(su)).send({ enabled: true }).expect(200);
  });

  it("l'écriture reste réservée à `settings:update` : les treize autres rôles reçoivent 403", async () => {
    for (const role of ROLES.filter((r) => r !== "superadmin" && r !== "admin")) {
      await base().patch("/api/flags/triage").set(auth(await token(`ecrivain.${role}`, role))).send({ enabled: false }).expect(403);
    }
    expect((await base().get("/api/flags").set(auth(await token("y.tazi", "pct_operations"))).expect(200)).body.triage).toBe(true);
  });

  it("« Sismologie » et « Épreuve des moyens » sont des modules pilotables, ouverts par défaut", async () => {
    const su = await token("m.zraib", "superadmin");
    const avant = (await base().get("/api/flags").set(auth(su)).expect(200)).body as Record<string, boolean>;
    expect(avant.seismic).toBe(true);
    expect(avant.simulation).toBe(true);
    for (const key of ["seismic", "simulation"]) {
      const coupe = await base().patch(`/api/flags/${key}`).set(auth(su)).send({ enabled: false }).expect(200);
      expect(coupe.body[key]).toBe(false);
      const rouvert = await base().patch(`/api/flags/${key}`).set(auth(su)).send({ enabled: true }).expect(200);
      expect(rouvert.body[key]).toBe(true);
    }
  });

  it("une clé inconnue est refusée (404), y compris un nom de propriété héritée", async () => {
    const su = await token("m.zraib", "superadmin");
    for (const key of ["inconnu", "hospinet", "toString", "constructor"]) {
      await base().patch(`/api/flags/${key}`).set(auth(su)).send({ enabled: false }).expect(404);
    }
    const apres = (await base().get("/api/flags").set(auth(su)).expect(200)).body as Record<string, boolean>;
    expect(Object.keys(apres).sort()).toEqual(Object.keys(DEFAULT_FLAGS).sort());
  });
});

describe("Interrupteurs de module — clés et valeurs par défaut", () => {
  it("les clés sont celles des interrupteurs de l'écran Paramètres › Modules", () => {
    // Liste recopiée de `FLAGGABLE_KEYS` (apps/web/src/lib/nav.ts) : les deux
    // paquets ne s'importent pas, ce test tient l'accord.
    const ecran = [
      "incidents", "map", "seismic", "dispatch", "triage",
      "equip", "units", "personnel", "workorders",
      "hospitals", "ics", "damage", "shelters",
      "orsec", "plans", "comms", "reports", "analytics", "assistant", "simulation",
    ];
    expect(Object.keys(DEFAULT_FLAGS).sort()).toEqual([...ecran].sort());
    expect(Object.values(DEFAULT_FLAGS).every((v) => v === true)).toBe(true);
  });

  it("isFlagKey ne reconnaît que les modules pilotables", () => {
    expect(isFlagKey("seismic")).toBe(true);
    expect(isFlagKey("simulation")).toBe(true);
    expect(isFlagKey("inconnu")).toBe(false);
    expect(isFlagKey("toString")).toBe(false);
  });

  it("un stockage antérieur à un module le sert à sa valeur par défaut, sans toucher aux valeurs enregistrées", () => {
    const ancien = { incidents: true, triage: false };
    const servi = withDefaults(ancien);
    expect(servi.triage).toBe(false);
    expect(servi.seismic).toBe(true);
    expect(servi.simulation).toBe(true);
    expect(Object.keys(servi).sort()).toEqual(Object.keys(DEFAULT_FLAGS).sort());
  });
});

// Le contrat du dépôt se rejoue sur PostgreSQL dès qu'une base de test est
// désignée (`ARGOS_TEST_DATABASE_URL=postgres://… npm test`, schéma appliqué
// par les migrations) ; la CI en fournit une.
const url = process.env.ARGOS_TEST_DATABASE_URL;
const pool = url ? new Pool({ connectionString: url }) : null;
const db = pool ? drizzle(pool, { schema }) : null;
afterAll(async () => {
  await pool?.end();
});

const REPOS: [string, () => Promise<FlagsRepository>][] = [
  ["mémoire", async () => new FlagsMemoryRepository()],
  ...(db
    ? ([
        [
          "PostgreSQL",
          async () => {
            await db.execute(sql`truncate feature_flags`);
            return new FlagsDrizzleRepository(db);
          },
        ],
      ] as [string, () => Promise<FlagsRepository>][])
    : []),
];

describe.each(REPOS)("Dépôt des interrupteurs — %s", (_nom, make) => {
  let repo: FlagsRepository;
  beforeEach(async () => {
    repo = await make();
  });

  it("sert tous les modules pilotables, ouverts par défaut", async () => {
    expect(await repo.all()).toEqual(DEFAULT_FLAGS);
  });

  it("garde une bascule, et rend la matrice entière", async () => {
    const apres = await repo.set("seismic", false);
    expect(apres).toEqual({ ...DEFAULT_FLAGS, seismic: false });
    expect(await repo.all()).toEqual({ ...DEFAULT_FLAGS, seismic: false });
    expect((await repo.set("seismic", true)).seismic).toBe(true);
  });

  it("refuse une clé inconnue sans rien enregistrer", async () => {
    await expect(repo.set("inconnu", false)).rejects.toBeInstanceOf(NotFoundException);
    await expect(repo.set("toString", false)).rejects.toBeInstanceOf(NotFoundException);
    expect(await repo.all()).toEqual(DEFAULT_FLAGS);
  });
});

(db ? describe : describe.skip)("Dépôt des interrupteurs — PostgreSQL, table semée avant l'ajout d'un module", () => {
  it("sert les modules absents de la table à leur valeur par défaut, et les bascule sans migration", async () => {
    if (!db) return;
    await db.execute(sql`truncate feature_flags`);
    // Table telle qu'une installation antérieure l'a semée : ni `seismic` ni `simulation`.
    const anciens = Object.keys(DEFAULT_FLAGS).filter((k) => k !== "seismic" && k !== "simulation");
    await db.insert(featureFlags).values(anciens.map((key) => ({ key, enabled: key !== "triage" })));
    const repo = new FlagsDrizzleRepository(db);
    expect(await repo.all()).toEqual({ ...DEFAULT_FLAGS, triage: false });
    expect(await repo.set("simulation", false)).toEqual({ ...DEFAULT_FLAGS, triage: false, simulation: false });
    await db.execute(sql`truncate feature_flags`);
  });
});
