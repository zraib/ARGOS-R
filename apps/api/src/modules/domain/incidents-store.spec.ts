import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import type { Incident, IncidentPost, IncidentVictim } from "@/modules/domain/domain.types";
import { DrizzleIncidentsStore } from "@/modules/domain/incidents.drizzle.store";
import type { IncidentsSnapshot, IncidentsStore } from "@/modules/domain/incidents.store";
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";

// ============================================================================
// Incidents en base — le magasin, puis le passage de domain.json.
//
// Le contrat du magasin se rejoue sur PostgreSQL dès qu'une base de test est
// désignée (`ARGOS_TEST_DATABASE_URL=postgres://… npm test`, schéma appliqué
// par les migrations) ; la CI en fournit une. Sans elle, seul le magasin de
// référence en mémoire le rejoue.
// ============================================================================

/** Magasin de référence : ce que tout magasin doit faire, sans base. */
class MemoryIncidentsStore implements IncidentsStore {
  saved: IncidentsSnapshot | null = null;
  saves = 0;
  failNext = false;
  async load(): Promise<IncidentsSnapshot | null> {
    return this.saved ? structuredClone(this.saved) : null;
  }
  async save(snapshot: IncidentsSnapshot): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("base injoignable");
    }
    this.saves++;
    this.saved = structuredClone(snapshot);
  }
}

const incident = (id: string, over: Partial<Incident> = {}): Incident => ({
  id,
  type: "seisme",
  titre: `Incident ${id}`,
  region: "Casablanca-Settat",
  sev: "high",
  st: "open",
  time: "08:00",
  x: 0,
  y: 0,
  ll: [-7.6, 33.6],
  ...over,
});

const victime = (id: string, incidentId: string, over: Partial<IncidentVictim> = {}): IncidentVictim => ({
  id,
  incidentId,
  kind: "injured",
  sex: "f",
  lastName: "Alaoui",
  createdAt: "2026-11-30T08:00:00Z",
  updatedAt: "2026-11-30T08:00:00Z",
  by: "a.pco_operations",
  ...over,
});

const poste = (id: string, incidentId: string, over: Partial<IncidentPost> = {}): IncidentPost => ({
  id,
  incidentId,
  kind: "pco_operations",
  ll: [-7.61, 33.59],
  label: "PC avancé",
  createdBy: "a.pco_operations",
  createdAt: "2026-11-30T08:00:00Z",
  updatedAt: "2026-11-30T08:00:00Z",
  ...over,
});

const etat = (over: Partial<IncidentsSnapshot> = {}): IncidentsSnapshot => ({
  seedVersion: 6,
  incidents: [],
  victims: [],
  posts: [],
  ...over,
});

const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));

const url = process.env.ARGOS_TEST_DATABASE_URL;
// Un seul client pour toute la suite, fermé à la fin : un pool resté ouvert
// empêcherait Jest de s'arrêter.
const pool = url ? new Pool({ connectionString: url }) : null;
const db = pool ? drizzle(pool, { schema }) : null;
afterAll(async () => {
  await pool?.end();
});

/** Un magasin neuf, et la façon de le « rouvrir » comme après un redémarrage. */
type Backend = { make: () => Promise<IncidentsStore>; reopen: (s: IncidentsStore) => IncidentsStore };
const BACKENDS: [string, Backend][] = [
  ["mémoire", { make: async () => new MemoryIncidentsStore(), reopen: (s) => s }],
  ...(db
    ? ([
        [
          "PostgreSQL",
          {
            make: async () => {
              await db.execute(sql`truncate incidents, incident_victims, incident_posts, domain_settings`);
              return new DrizzleIncidentsStore(db);
            },
            reopen: () => new DrizzleIncidentsStore(db),
          },
        ],
      ] as [string, Backend][])
    : []),
];

describe.each(BACKENDS)("Magasin des incidents — %s", (_nom, { make, reopen }) => {
  let store: IncidentsStore;
  beforeEach(async () => {
    store = await make();
  });

  it("un magasin jamais écrit le dit (null), sans inventer d'incident", async () => {
    await expect(store.load()).resolves.toBeNull();
  });

  it("rend ce qu'il a reçu : incident avec ses sous-incidents, victimes, postes, version", async () => {
    const a = incident("INC-1", {
      casualties: { dead: 1, injured: 4, missing: 0 },
      subIncidents: [{ id: "SUB-1", type: "incendie", sev: "medium", time: "08:10", ll: [-7.62, 33.58] }],
      responders: { units: ["U1"], hospitals: ["H2"] },
    });
    await store.save(etat({ incidents: [a], victims: [victime("V-1", "INC-1")], posts: [poste("P-1", "INC-1")] }));
    const relu = await reopen(store).load();
    expect(relu).toEqual(etat({ incidents: [a], victims: [victime("V-1", "INC-1")], posts: [poste("P-1", "INC-1")] }));
  });

  it("garde l'ordre d'un redémarrage à l'autre, même après une modification", async () => {
    const recent = incident("INC-3", { createdAt: "2026-12-31T10:00:00.000Z" });
    const ancien = incident("INC-2", { createdAt: "2026-12-30T10:00:00.000Z" });
    const victims = ["V-1", "V-2", "V-3"].map((id, i) => victime(id, "INC-3", { createdAt: `2026-12-31T1${i}:00:00.000Z` }));
    await store.save(etat({ incidents: [recent, ancien], victims }));
    await store.save(etat({ incidents: [{ ...recent, st: "prog" }, ancien], victims: [{ ...victims[0], lastName: "Berrada" }, victims[1], victims[2]] }));
    const relu = await reopen(store).load();
    expect([relu!.incidents.map((i) => i.id), relu!.victims.map((v) => v.id)]).toEqual([["INC-3", "INC-2"], ["V-1", "V-2", "V-3"]]);
  });

  it("suit chaque changement : modifié, retiré, ajouté — y compris après relecture", async () => {
    await store.save(
      etat({
        incidents: [incident("INC-1"), incident("INC-2")],
        victims: [victime("V-1", "INC-1"), victime("V-2", "INC-2")],
        posts: [poste("P-1", "INC-1"), poste("P-2", "INC-2")],
      }),
    );
    const suite = reopen(store);
    await suite.load();
    await suite.save(
      etat({
        incidents: [incident("INC-1", { st: "prog", archived: true }), incident("INC-3")],
        victims: [victime("V-1", "INC-1", { kind: "dead" })],
        posts: [poste("P-1", "INC-1", { label: "PC déplacé" }), poste("P-3", "INC-3")],
      }),
    );
    // Une seconde écriture sur la même instance : elle part de ce qui vient d'être écrit.
    await suite.save(
      etat({
        incidents: [incident("INC-1", { st: "prog", archived: true }), incident("INC-3", { titre: "Renommé" })],
        victims: [victime("V-1", "INC-1", { kind: "dead" })],
        posts: [poste("P-3", "INC-3")],
      }),
    );
    const relu = await reopen(store).load();
    expect(byId(relu!.incidents).map((i) => [i.id, i.st, i.archived ?? false, i.titre])).toEqual([
      ["INC-1", "prog", true, "Incident INC-1"],
      ["INC-3", "open", false, "Renommé"],
    ]);
    expect(relu!.victims.map((v) => [v.id, v.kind])).toEqual([["V-1", "dead"]]);
    expect(relu!.posts.map((p) => p.id)).toEqual(["P-3"]);
  });

  it("un magasin qui n'a rien relu remplace tout ce qui était enregistré", async () => {
    await store.save(etat({ incidents: [incident("INC-1"), incident("INC-2")], victims: [victime("V-1", "INC-1")] }));
    const autre = reopen(store);
    await autre.save(etat({ incidents: [incident("INC-9")] }));
    const relu = await reopen(store).load();
    expect(relu!.incidents.map((i) => i.id)).toEqual(["INC-9"]);
    expect(relu!.victims).toEqual([]);
  });

  it("un registre vidé reste un registre : la relecture rend une liste vide, pas null", async () => {
    await store.save(etat({ incidents: [incident("INC-1")] }));
    await store.save(etat({ seedVersion: 7 }));
    const relu = await reopen(store).load();
    expect(relu).toEqual(etat({ seedVersion: 7 }));
  });
});

describe("Incidents — passage de domain.json à la base", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  /**
   * Charge le service APRÈS avoir posé l'environnement (dev-store lit le dossier
   * à l'import). Le fichier peut se construire sur la version courante du seed :
   * il n'est lu qu'à l'instanciation du service.
   */
  function charger(fichier?: object | ((version: number) => object)) {
    const dir = mkdtempSync(join(tmpdir(), "argos-incidents-store-"));
    process.env.STATE_SNAPSHOT = "on";
    process.env.DEV_DATA_DIR = dir;
    let mod!: typeof import("@/modules/domain/domain.service");
    jest.isolateModules(() => {
      mod = require("@/modules/domain/domain.service") as typeof import("@/modules/domain/domain.service");
    });
    const version = mod.DOMAIN_SEED_VERSION;
    const contenu = typeof fichier === "function" ? fichier(version) : fichier;
    if (contenu) writeFileSync(join(dir, "domain.json"), JSON.stringify(contenu), "utf8");
    return { dir, DomainService: mod.DomainService, version };
  }

  it("base vide + domain.json : incidents, victimes et postes du fichier passent en base, et le fichier reste lisible", async () => {
    const { dir, DomainService, version } = charger((v) => ({
      seedVersion: v,
      incidents: [incident("INC-9001", { titre: "Créé sur la station" })],
      victims: [victime("V-1", "INC-9001")],
      posts: [poste("P-1", "INC-9001")],
    }));
    const avant = readFileSync(join(dir, "domain.json"), "utf8");
    const store = new MemoryIncidentsStore();
    const svc = new DomainService(store);
    await svc.onModuleInit();

    expect(store.saved?.seedVersion).toBe(version);
    expect(store.saved?.incidents.map((i) => i.id)).toEqual(["INC-9001"]);
    expect(store.saved?.victims.map((v) => v.id)).toEqual(["V-1"]);
    expect(store.saved?.posts.map((p) => p.id)).toEqual(["P-1"]);
    expect(readFileSync(join(dir, "domain.json"), "utf8")).toBe(avant);
  });

  it("base déjà remplie : elle fait autorité sur le fichier", async () => {
    const { DomainService, version } = charger({ seedVersion: 6, incidents: [incident("INC-FICHIER")] });
    const store = new MemoryIncidentsStore();
    store.saved = etat({ seedVersion: version, incidents: [incident("INC-BASE")], victims: [victime("V-9", "INC-BASE")] });
    const svc = new DomainService(store);
    await svc.onModuleInit();
    expect(svc.listIncidents().map((i) => i.id)).toEqual(["INC-BASE"]);
    expect(svc.listVictims("INC-BASE").map((v) => v.id)).toEqual(["V-9"]);
  });

  it("rien n'est écrit en base avant qu'elle ait été relue — même sur une montée de version du fichier", async () => {
    const { DomainService } = charger({ seedVersion: 1, incidents: [incident("INC-FICHIER")] });
    const store = new MemoryIncidentsStore();
    store.saved = etat({ incidents: [incident("INC-BASE")] });
    const svc = new DomainService(store);
    await svc.flushed();
    expect(store.saves).toBe(0);
  });

  it("base écrite avec un ancien jeu : la démonstration est reconstruite, le travail réel conservé", async () => {
    const { DomainService, version } = charger();
    const store = new MemoryIncidentsStore();
    store.saved = etat({
      seedVersion: version - 1,
      incidents: [incident("INC-9001", { titre: "Créé sur la station" }), incident("INC-DEMO-ANCIEN", { seeded: true })],
    });
    const svc = new DomainService(store);
    await svc.onModuleInit();
    await svc.flushed();
    const ids = svc.listIncidents().map((i) => i.id);
    expect(ids).toContain("INC-9001");
    expect(ids).not.toContain("INC-DEMO-ANCIEN");
    for (const s of SEED_INCIDENTS) expect(ids).toContain(s.id);
    expect(store.saved?.seedVersion).toBe(version);
    expect(store.saved?.incidents.map((i) => i.id).sort()).toEqual([...ids].sort());
  });

  it("chaque changement est écrit en base ; une écriture ratée est rattrapée par la suivante", async () => {
    const { DomainService } = charger();
    const store = new MemoryIncidentsStore();
    const svc = new DomainService(store);
    await svc.onModuleInit();

    store.failNext = true;
    const a = svc.createIncident(incident("ignoré", { titre: "Premier" }));
    await svc.flushed();
    expect(store.saved?.incidents.some((i) => i.id === a.id)).toBe(false);

    const b = svc.createIncident(incident("ignoré", { titre: "Second" }));
    await svc.flushed();
    expect(store.saved?.incidents.map((i) => i.id)).toEqual(expect.arrayContaining([a.id, b.id]));

    await svc.deleteIncident(a.id, "superadmin");
    await svc.flushed();
    expect(store.saved?.incidents.some((i) => i.id === a.id)).toBe(false);
  });
});
