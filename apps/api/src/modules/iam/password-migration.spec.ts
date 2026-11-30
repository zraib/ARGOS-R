import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ============================================================================
// Une station déjà en service a un `/data/iam.json` écrit avant le hachage :
// mots de passe EN CLAIR. Au premier démarrage du nouveau code, ils sont
// remplacés par leur empreinte, l'instantané est réécrit, et chacun se
// connecte toujours avec son mot de passe.
// ============================================================================

describe("IAM — migration des mots de passe en clair d'un instantané existant", () => {
  const saved = { ...process.env };
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "argos-iam-migration-"));
    writeFileSync(
      join(dir, "iam.json"),
      JSON.stringify({
        users: [
          { id: "u-x", matricule: "a.test", nom: "A. Test", roles: ["admin"], passwordChanged: true, password: "MonMotDePasse-1", tempPassword: null, activatedByAdmin: true, disabled: false, online: false, createdBy: "système", createdAt: "2026-01-01T00:00:00Z", lastLogin: null },
        ],
      }),
      "utf8",
    );
    process.env.STATE_SNAPSHOT = "on";
    process.env.DEV_DATA_DIR = dir;
  });

  afterAll(() => {
    process.env = { ...saved };
  });

  it("hache au chargement, réécrit l'instantané, et la connexion fonctionne toujours", () => {
    jest.isolateModules(() => {
      // Chargés APRÈS avoir posé DEV_DATA_DIR : dev-store lit le dossier à l'import.
      const { flushDevState } = require("@/common/dev-store") as typeof import("@/common/dev-store");
      const { UsersService } = require("@/modules/iam/users.service") as typeof import("@/modules/iam/users.service");

      const users = new UsersService();
      flushDevState();

      const onDisk = JSON.parse(readFileSync(join(dir, "iam.json"), "utf8")) as { users: Array<{ matricule: string; password?: string }> };
      const migrated = onDisk.users.find((u) => u.matricule === "a.test");
      expect(migrated?.password).toMatch(/^scrypt\$/);
      expect(readFileSync(join(dir, "iam.json"), "utf8")).not.toContain("MonMotDePasse-1");

      expect(users.authenticate("a.test", "MonMotDePasse-1")).not.toBeNull();
      expect(users.authenticate("a.test", "autre")).toBeNull();
    });
  });
});
