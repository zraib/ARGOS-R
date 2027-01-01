import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MOYENS_FR } from "@/lib/i18n/areas/moyens.fr";

// L'écran reconnaît le mot que le serveur met à la place d'un nom caché pour le
// dire dans sa langue (`useHiddenName`) : les deux doivent rester les mêmes.
describe("les mots mis à la place d'un moyen caché", () => {
  const server = (path: string) => readFileSync(resolve(__dirname, "../../../../api/src/modules", path), "utf8");
  it.each([
    ["HIDDEN_NAME", "domain/means-view.service.ts", MOYENS_FR.hidden_unit],
    ["HIDDEN_SITE", "triage/application/triage.service.ts", MOYENS_FR.hidden_hospital],
    ["HIDDEN_MORGUE", "triage/application/triage.service.ts", MOYENS_FR.hidden_morgue],
  ])("%s", (name, path, word) => expect(server(path)).toContain(`const ${name} = "${word}";`));
});
