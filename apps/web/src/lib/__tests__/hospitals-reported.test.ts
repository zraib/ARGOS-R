import { describe, expect, it } from "vitest";
import { freeBeds, freeIcuBeds, icuOccupancyPct, isReported, occupancyPct } from "@/lib/hospitals";
import { computeSituationalAwarenessFallback } from "@/lib/ai/situational/engine";
import { hospitalRow, occupancyText, rowFreeBeds } from "@/lib/ai/assistant/rows";
import type { Hospital } from "@/lib/types";

// Un établissement qui n'a pas DÉCLARÉ son occupation (`reportedAt` absent) a
// des zéros qui ne disent rien : ni lits libres, ni taux, ni place proposée.
const hop = (id: string, over: Partial<Hospital> = {}): Hospital => ({
  id, nom: id, ville: "Rabat", lits: 200, occ: 0, rea: 20, reaOcc: 0, staff: 0, amb: 0, heli: 0, x: 0, y: 0, ll: [-6.84, 34.02],
  ...over,
});

describe("occupation déclarée", () => {
  it("sans déclaration : ni lits libres ni taux", () => {
    const h = hop("H1");
    expect(isReported(h)).toBe(false);
    expect(freeBeds(h)).toBeNull();
    expect(freeIcuBeds(h)).toBeNull();
    expect(occupancyPct(h)).toBeNull();
    expect(icuOccupancyPct(h)).toBeNull();
  });

  it("avec déclaration : les chiffres déclarés", () => {
    const h = hop("H1", { occ: 150, reaOcc: 5, reportedAt: "2026-12-01T08:00:00Z" });
    expect(freeBeds(h)).toBe(50);
    expect(freeIcuBeds(h)).toBe(15);
    expect(occupancyPct(h)).toBe(75);
    expect(icuOccupancyPct(h)).toBe(25);
  });

  it("l'assistant écrit « non renseignée », pas 0 % ni des lits libres", () => {
    const row = hospitalRow(hop("H1"));
    expect(row.occPct).toBeNull();
    expect(rowFreeBeds(row)).toBeNull();
    expect(occupancyText(row)).toMatch(/non renseignée/);
    expect(occupancyText(row)).not.toMatch(/lits libres/);
  });

  it("la conscience situationnelle ne redirige pas vers un établissement muet", () => {
    const sa = computeSituationalAwarenessFallback({
      incidents: [],
      hospitals: [hop("muet"), hop("declare", { occ: 100, reportedAt: "2026-12-01T08:00:00Z" })],
      units: [],
      dashStats: null,
      now: Date.parse("2026-12-01T09:00:00Z"),
    });
    expect(sa.predictions.redirection).toEqual({ nHopitaux: 1, litsRedirigeables: 100 });
  });
});
