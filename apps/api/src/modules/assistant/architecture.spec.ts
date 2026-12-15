// ============================================================================
// IRIS — test d'architecture du module « assistant »
//
// Règle de dépendance (de l'extérieur vers l'intérieur, jamais l'inverse) :
//   http / infrastructure  →  application  →  ports  →  domain
// Le domaine (consignes, garde, réglages) ne connaît ni Nest ni le réseau ;
// seule la racine de composition connaît les runtimes concrets.
// ============================================================================

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MODULE_DIR = join(__dirname);

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (entry.endsWith(".ts") && !entry.endsWith(".spec.ts")) out.push(full);
  }
  return out;
}

function importsOf(file: string): string[] {
  const src = readFileSync(file, "utf8");
  return [...src.matchAll(/(?:^|\n)\s*import\s[^;]*?from\s+["']([^"']+)["']/g)].map((m) => m[1]);
}

const files = sourceFiles(MODULE_DIR);
const inLayer = (layer: string) => files.filter((f) => f.includes(`/assistant/${layer}/`));

describe("Architecture du module assistant — règle de dépendance", () => {
  it("le module contient ses couches", () => {
    for (const layer of ["domain", "ports", "application", "infrastructure", "http", "forecasts", "copilot"]) {
      expect(inLayer(layer).length).toBeGreaterThan(0);
    }
  });

  it("le DOMAINE ne dépend que de lui-même", () => {
    for (const file of inLayer("domain")) {
      for (const spec of importsOf(file)) expect(spec).toMatch(/^@\/modules\/assistant\/domain\//);
    }
  });

  it("les PORTS ne dépendent que du domaine (et des formes de la première couche du Copilot)", () => {
    for (const file of inLayer("ports")) {
      for (const spec of importsOf(file)) expect(spec).toMatch(/^@\/modules\/assistant\/(domain\/|ports\/|copilot(\/|$))/);
    }
  });

  it("APPLICATION ne touche ni au réseau, ni aux adaptateurs, ni au HTTP", () => {
    const forbidden = [/^node:/, /\/infrastructure\//, /\/http\//, /^@nestjs\/(?!common$)/, /class-validator/, /class-transformer/, /^express$/];
    for (const file of inLayer("application")) {
      for (const spec of importsOf(file)) for (const bad of forbidden) expect(spec).not.toMatch(bad);
    }
  });

  it("les calculs de prévision sont PURS : ni Nest, ni runtime, ni réseau", () => {
    for (const file of inLayer("forecasts")) {
      for (const spec of importsOf(file)) {
        expect(spec).not.toMatch(/^@nestjs\//);
        expect(spec).not.toMatch(/^node:/);
        expect(spec).not.toMatch(/\/assistant\/(application|infrastructure|http|ports)\//);
      }
    }
  });

  it("la lecture des questions (première couche du Copilot) est PURE : ni Nest, ni runtime, ni réseau", () => {
    for (const file of inLayer("copilot")) {
      for (const spec of importsOf(file)) {
        expect(spec).not.toMatch(/^@nestjs\//);
        expect(spec).not.toMatch(/^node:/);
        expect(spec).not.toMatch(/\/assistant\/(application|infrastructure|http|ports)\//);
      }
      // Les données des autres modules n'y entrent que par leurs formes.
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/(?:^|\n)\s*import\s+(type\s+)?[^;]*?from\s+["'](@\/modules\/(?!assistant\/)[^"']+)["']/g)) {
        expect(`${m[2]} ${m[1] ? "type" : "value"}`).toBe(`${m[2]} type`);
      }
    }
  });

  it("seule la racine de composition connaît les runtimes concrets", () => {
    const others = files.filter((f) => !f.endsWith("assistant.module.ts") && !f.includes("/infrastructure/"));
    for (const file of others) {
      for (const spec of importsOf(file)) expect(spec).not.toMatch(/\/assistant\/infrastructure\//);
    }
  });

  it("aucune adresse de runtime n'est écrite en dur hors de la fabrique", () => {
    for (const file of files.filter((f) => !f.endsWith("runtime.factory.ts"))) {
      expect(readFileSync(file, "utf8")).not.toMatch(/11434|host\.docker\.internal/);
    }
  });
});
