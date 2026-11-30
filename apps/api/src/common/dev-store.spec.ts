import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Logger } from "@nestjs/common";
import { readSnapshot, writeSnapshot } from "@/common/dev-store";

// ============================================================================
// Sur la station, les instantanés JSON SONT la base. Ce que ces tests
// verrouillent : une écriture remplace le fichier d'un coup en gardant la
// version précédente ; un fichier illisible n'est jamais remplacé par le jeu
// de démonstration — on reprend la copie, et le fichier abîmé est gardé.
// ============================================================================

describe("dev-store — instantanés sûrs", () => {
  let dir: string;

  beforeAll(() => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "argos-snapshot-"));
  });

  it("écrit puis relit ; la version précédente est gardée en .bak ; aucun .tmp ne traîne", () => {
    writeSnapshot(dir, "iam", { v: 1 });
    expect(readSnapshot(dir, "iam", null)).toEqual({ v: 1 });
    expect(existsSync(join(dir, "iam.json.bak"))).toBe(false);

    writeSnapshot(dir, "iam", { v: 2 });
    expect(readSnapshot(dir, "iam", null)).toEqual({ v: 2 });
    expect(JSON.parse(readFileSync(join(dir, "iam.json.bak"), "utf8"))).toEqual({ v: 1 });
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  it("fichier absent : le repli", () => {
    expect(readSnapshot(dir, "absent", { seed: true })).toEqual({ seed: true });
  });

  it("fichier tronqué : la copie .bak est reprise et le fichier abîmé mis de côté", () => {
    writeSnapshot(dir, "domain", { incidents: ["réel-1"] });
    writeSnapshot(dir, "domain", { incidents: ["réel-1", "réel-2"] });
    writeFileSync(join(dir, "domain.json"), '{"incidents": ["réel-1", "ré', "utf8");

    expect(readSnapshot(dir, "domain", { incidents: ["démo"] })).toEqual({ incidents: ["réel-1"] });
    const aside = readdirSync(dir).filter((f) => f.startsWith("domain.corrupt-"));
    expect(aside).toHaveLength(1);
    expect(readFileSync(join(dir, aside[0]), "utf8")).toContain("réel-1");
  });

  it("fichier illisible sans copie : repli, mais le fichier abîmé est gardé, pas écrasé", () => {
    writeFileSync(join(dir, "missions.json"), "{pas du json", "utf8");

    expect(readSnapshot(dir, "missions", [])).toEqual([]);
    expect(existsSync(join(dir, "missions.json"))).toBe(false);
    const aside = readdirSync(dir).filter((f) => f.startsWith("missions.corrupt-"));
    expect(aside).toHaveLength(1);
    expect(readFileSync(join(dir, aside[0]), "utf8")).toBe("{pas du json");
  });
});
