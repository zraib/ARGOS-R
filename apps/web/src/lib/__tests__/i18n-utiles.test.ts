import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { FR_DICT } from "@/lib/i18n/translations.fr";

// Un texte que plus aucun écran ne montre se retire des trois langues. Est
// utile une clé que le code nomme, ou que l'on lit par son groupe : `x[clé]`,
// « `préfixe_${…}` », ou une liste.

/** Groupes lus par une valeur du serveur : la classe de danger d'une substance, la nature d'un événement. */
const BY_VALUE = [
  "modules.simu.chem.adr",
  "modules.evacuation.ev",
  // Le registre des scénarios : le modèle, les chiffres, les contours et ce
  // que le phénomène atteint sont nommés par le serveur (ADR 0100).
  "modules.simu.scen.model",
  "modules.simu.scen.figure",
  "modules.simu.scen.zone",
  "modules.simu.scen.reach_kind",
];

const SRC = join(__dirname, "../..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (f.isDirectory()) return f.name === "__tests__" || path.endsWith("lib/i18n") ? [] : sources(path);
    return /\.tsx?$/.test(f.name) && !/\.test\.|\.d\.ts$/.test(f.name) ? [readFileSync(path, "utf8")] : [];
  });
}

const code = sources(SRC).join("\n");
const names = new Set(code.match(/[A-Za-z_]\w*/g));
const indexed = new Set([...code.matchAll(/(\w+)(?:\?\.)?\[(?!\])/g)].map((m) => m[1]));
const prefixes = [...new Set([...code.matchAll(/`([a-z]\w*_)\$\{/g)].map((m) => m[1]))];

function unused(node: unknown, path: string[] = []): string[] {
  if (typeof node === "string") {
    const key = path[path.length - 1];
    const used = names.has(key) || indexed.has(path[path.length - 2]) || prefixes.some((p) => key.startsWith(p));
    return used ? [] : [path.join(".")];
  }
  if (!node || typeof node !== "object" || Array.isArray(node) || BY_VALUE.includes(path.join("."))) return [];
  return Object.entries(node).flatMap(([k, v]) => unused(v, [...path, k]));
}

describe("Textes de l'interface", () => {
  it("aucun texte que plus rien ne montre", () => {
    expect([...unused(FR_DICT, ["dict"]), ...unused(FR_MODULES, ["modules"])]).toEqual([]);
  });
});
