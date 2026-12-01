import { describe, expect, it } from "vitest";
import { interpret } from "@/lib/ai/assistant";
import type { AiContext } from "@/lib/ai/assistant";
import { buildOrsecBoard } from "@/lib/orsec";
import type { Incident } from "@/lib/types";

// Le brouillon de SITREP ne cite que ce que le poste sait : plus d'opération,
// de lieu ni d'échéance écrits dans le code.
const ctxAvec = (incidents: Incident[], alertLevel: 1 | 2 | 3 | 4): AiContext => ({
  incidents,
  movements: [],
  units: [],
  hospitals: [],
  equipment: [],
  orsec: buildOrsecBoard({ alertLevel, dashStats: null, incidents, units: [], hospitals: [], shelters: [] }),
});

const LITTERAUX = /SALAMA|Al Haouz|M5\.9|RP2010|14h00|Amizmiz/;

describe("SITREP — brouillon depuis les données réelles", () => {
  it("station vide : aucune opération, aucun littéral d'exemple", () => {
    const r = interpret("Rédige le SITREP", ctxAvec([], 2));
    expect(r.intent).toBe("sitrep");
    expect(r.text).toContain("niveau d'alerte 2");
    expect(r.text).toContain("aucune opération active");
    expect(r.text).not.toMatch(LITTERAUX);
  });

  it("cite les incidents actifs, leur bilan et le niveau servi par l'API", () => {
    const inc = {
      id: "INC-0101", type: "flood", titre: "Crue de l'oued", region: "Souss-Massa", sev: "high", st: "open",
      time: "08:10", ll: [-9.6, 30.4], x: 0, y: 0, casualties: { dead: 1, injured: 4, missing: 2 },
    } as Incident;
    const r = interpret("SITREP", ctxAvec([inc], 3));
    expect(r.text).toContain("INC-0101 — Crue de l'oued (Souss-Massa)");
    expect(r.text).toContain("1 décès, 4 blessés, 2 disparus");
    expect(r.text).toContain("niveau d'alerte 3");
    expect(r.text).not.toMatch(LITTERAUX);
    expect(r.stats?.rescued).toBeUndefined();
  });
});
