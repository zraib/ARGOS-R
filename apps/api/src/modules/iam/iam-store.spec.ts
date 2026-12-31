import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { DrizzleIamStore } from "@/modules/iam/iam.drizzle.store";
import type { IamSnapshot, IamStore } from "@/modules/iam/iam.store";
import type { ManagedUser } from "@/modules/iam/users.service";

// ============================================================================
// Registre des comptes en base — le magasin, puis le passage de iam.json.
//
// Le contrat du magasin se rejoue sur PostgreSQL dès qu'une base de test est
// désignée (`ARGOS_TEST_DATABASE_URL=postgres://… npm test`, schéma appliqué
// par les migrations) ; la CI en fournit une. Sans elle, seul le magasin de
// référence en mémoire le rejoue.
// ============================================================================

/** Magasin de référence : ce que tout magasin doit faire, sans base. */
class MemoryIamStore implements IamStore {
  saved: IamSnapshot | null = null;
  saves = 0;
  failNext = false;
  async load(): Promise<IamSnapshot | null> {
    return this.saved ? structuredClone(this.saved) : null;
  }
  async save(snapshot: IamSnapshot): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("base injoignable");
    }
    this.saves++;
    this.saved = structuredClone({ ...snapshot, users: snapshot.users.map((u) => ({ ...u, online: false })) });
  }
}

const compte = (id: string, matricule: string, over: Partial<ManagedUser> = {}): ManagedUser => ({
  id,
  matricule,
  nom: `Compte ${id}`,
  roles: ["pco_operations"],
  passwordChanged: true,
  password: "scrypt$empreinte",
  tempPassword: null,
  activatedByAdmin: true,
  disabled: false,
  online: true,
  createdBy: "système",
  createdAt: "2026-11-30T08:00:00Z",
  lastLogin: null,
  ...over,
});

const url = process.env.ARGOS_TEST_DATABASE_URL;
// Un seul client pour toute la suite, fermé à la fin : un pool resté ouvert
// empêcherait Jest de s'arrêter.
const pool = url ? new Pool({ connectionString: url }) : null;
const db = pool ? drizzle(pool, { schema }) : null;
afterAll(async () => {
  await pool?.end();
});

const STORES: [string, () => Promise<IamStore>][] = [
  ["mémoire", async () => new MemoryIamStore()],
  ...(db
    ? ([
        [
          "PostgreSQL",
          async () => {
            await db.execute(sql`truncate iam_accounts, iam_settings`);
            return new DrizzleIamStore(db);
          },
        ],
      ] as [string, () => Promise<IamStore>][])
    : []),
];

describe.each(STORES)("Magasin du registre des comptes — %s", (_nom, make) => {
  let store: IamStore;
  beforeEach(async () => {
    store = await make();
  });

  it("un magasin vide le dit (null), sans inventer de compte", async () => {
    await expect(store.load()).resolves.toBeNull();
  });

  it("rend ce qu'il a reçu, sauf l'état de session : on repart hors ligne", async () => {
    const a = compte("u-a", "a.alpha", { assignments: { hospital: "H2" }, grade: "Colonel" });
    await store.save({ users: [a], roleFeatures: { pco_operations: { carte: true } } as unknown as IamSnapshot["roleFeatures"] });
    const relu = await store.load();
    expect(relu?.users).toEqual([{ ...a, online: false }]);
    expect(relu?.roleFeatures).toEqual({ pco_operations: { carte: true } });
  });

  it("remplace le registre d'un bloc : un compte retiré disparaît, un compte modifié est réécrit", async () => {
    await store.save({ users: [compte("u-a", "a.alpha"), compte("u-b", "b.bravo")] });
    await store.save({ users: [compte("u-b", "b.bravo", { disabled: true, nom: "Bravo modifié" })] });
    const relu = await store.load();
    expect(relu?.users.map((u) => [u.id, u.nom, u.disabled])).toEqual([["u-b", "Bravo modifié", true]]);
  });
});

describe("Comptes — passage de iam.json à la base", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  /** Charge le service APRÈS avoir posé l'environnement (dev-store lit le dossier à l'import). */
  function charger(fichier?: object) {
    const dir = mkdtempSync(join(tmpdir(), "argos-iam-store-"));
    if (fichier) writeFileSync(join(dir, "iam.json"), JSON.stringify(fichier), "utf8");
    process.env.STATE_SNAPSHOT = "on";
    process.env.DEV_DATA_DIR = dir;
    let mod!: typeof import("@/modules/iam/users.service");
    jest.isolateModules(() => {
      mod = require("@/modules/iam/users.service") as typeof import("@/modules/iam/users.service");
    });
    return { dir, UsersService: mod.UsersService };
  }

  it("base vide + iam.json : les comptes du fichier passent en base, mots de passe compris, et le fichier reste intact", async () => {
    const fichier = { users: [compte("u-x", "x.ray", { roles: ["admin"], password: "MotDePasse-Clair-1" })] };
    const { dir, UsersService } = charger(fichier);
    const avant = readFileSync(join(dir, "iam.json"), "utf8");
    const store = new MemoryIamStore();
    const svc = new UsersService(store);
    await svc.onModuleInit();

    const enBase = store.saved?.users.find((u) => u.matricule === "x.ray");
    expect(enBase).toBeDefined();
    expect(enBase?.password).not.toBe("MotDePasse-Clair-1"); // haché au passage
    expect(svc.verifyPassword("x.ray", "MotDePasse-Clair-1")).toBe(true);
    expect(readFileSync(join(dir, "iam.json"), "utf8")).toBe(avant);
  });

  it("base déjà remplie : elle fait autorité, le fichier n'est pas relu", async () => {
    const { UsersService } = charger({ users: [compte("u-x", "x.ray", { nom: "Version du fichier" })] });
    const store = new MemoryIamStore();
    store.saved = { users: [compte("u-x", "x.ray", { nom: "Version en base", online: false })] };
    const svc = new UsersService(store);
    await svc.onModuleInit();
    expect(svc.ownProfile("x.ray").nom).toBe("Version en base");
  });

  it("un compte de démonstration au nom abrégé reçoit son nom complet ; un nom changé par un administrateur reste", async () => {
    const { UsersService } = charger();
    const store = new MemoryIamStore();
    const grade = "Commandant";
    store.saved = { users: [compte("u-1", "s.bennani", { nom: "Cdt. S. Bennani", grade }), compte("u-2", "h.alami", { nom: "Alami El Idrissi", grade })] };
    const svc = new UsersService(store);
    await svc.onModuleInit();
    expect(svc.ownProfile("s.bennani")).toMatchObject({ nom: "Saad Bennani", grade: "Commandant du génie" });
    expect(svc.ownProfile("h.alami")).toMatchObject({ nom: "Alami El Idrissi", grade: "Commandant" });
  });

  it("chaque changement est écrit en base ; une écriture ratée est rattrapée par la suivante", async () => {
    const { UsersService } = charger();
    const store = new MemoryIamStore();
    const svc = new UsersService(store);
    await svc.onModuleInit();
    const matricule = store.saved!.users[0].matricule;

    store.failNext = true;
    svc.updateOwnProfile(matricule, { nom: "Premier nom" });
    await svc.flushed();
    expect(store.saved!.users[0].nom).not.toBe("Premier nom");

    svc.updateOwnProfile(matricule, { nom: "Second nom" });
    await svc.flushed();
    expect(store.saved!.users.find((u) => u.matricule === matricule)?.nom).toBe("Second nom");
  });
});
