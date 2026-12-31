// ============================================================================
// IRIS — un droit d'écrire qui n'ouvre rien ment à celui qui le lit (ADR 0065)
//
// La matrice s'affiche dans l'administration et dans `docs/roles-et-droits.md`.
// Ce test lit le code : chaque droit d'ajouter, de modifier ou d'archiver
// qu'elle accorde est demandé par une route, ou vérifié par une règle.
// ============================================================================

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { HOLDER_DEFS } from "@/modules/roster/http/roster.controller";
import { ROLES, ROLE_PERMISSIONS } from "@/shared/permissions";

const SRC = join(__dirname, "..");
const read = (dir: string): string =>
  readdirSync(dir, { withFileTypes: true })
    .map((f) => {
      const path = join(dir, f.name);
      if (f.isDirectory()) return read(path);
      return /\.ts$/.test(f.name) && !/\.spec\.ts$|^permissions\.ts$|\.generated\.ts$/.test(f.name) ? readFileSync(path, "utf8") : "";
    })
    .join("\n");

describe("La matrice des droits", () => {
  it("n'accorde aucun droit d'écrire que rien ne demande", () => {
    const code = read(SRC);
    // Les listes nominatives et les parcs composent le leur depuis la nature de l'entité.
    const composed = new Set(HOLDER_DEFS.flatMap((d) => [d.members, d.vehicles].flatMap((r) => ["create", "update", "archive"].map((a) => `${r.module}:${a}`))));
    const idle = ROLES.flatMap((role) => {
      const granted = ROLE_PERMISSIONS[role];
      return granted === "*" ? [] : granted.filter((p) => !p.endsWith(":view") && !composed.has(p) && !code.includes(`"${p}"`)).map((p) => `${role} ${p}`);
    });
    expect(idle).toEqual([]);
  });
});
