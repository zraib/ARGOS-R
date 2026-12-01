import { describe, expect, it } from "vitest";
import { buildOrsecBoard, orsecValue } from "@/lib/orsec";
import type { DashStats } from "@/lib/types";

const vide = { alertLevel: 1 as const, dashStats: null, incidents: [], units: [], hospitals: [], shelters: [] };

describe("tableau ORSEC — sources réelles seulement", () => {
  it("station vide : zéros réels, « non renseigné » pour ce qui n'a pas de source, listes vides", () => {
    const b = buildOrsecBoard(vide);
    expect(b.planLevel).toBe(1);
    expect(b.casualties).toEqual({ dead: 0, injured: 0, missing: 0, rescued: null });
    expect(b.vehicles).toEqual({ engaged: null, available: null });
    expect(b.hospitalLoad).toBeNull();
    expect(b.sheltersActive).toBe(0);
    expect([b.org, b.decisions, b.duty]).toEqual([[], [], []]);
  });

  it("niveau, bilan, unités, effectifs, charge et abris viennent des données du poste", () => {
    const b = buildOrsecBoard({
      alertLevel: 4,
      dashStats: null,
      incidents: [
        { casualties: { dead: 2, injured: 5, missing: 1 } },
        { casualties: { dead: 9, injured: 9, missing: 9 }, archived: true },
      ],
      units: [{ dispo: "deployed", eff: 120 }, { dispo: "ready", eff: 80 }, { dispo: "standby", eff: 40 }],
      hospitals: [{ lits: 100, occ: 60, reportedAt: "2026-12-01T08:00:00Z" }, { lits: 100, occ: 80, reportedAt: "2026-12-01T08:00:00Z" }, { lits: 500, occ: 0 }],
      shelters: [{}, {}],
    });
    expect(b.planLevel).toBe(4);
    expect(b.casualties).toEqual({ dead: 2, injured: 5, missing: 1, rescued: null });
    expect(b.units).toEqual({ engaged: 1, available: 1 });
    expect(b.personnel).toEqual({ engaged: 120, available: 80 });
    expect(b.hospitalLoad).toBe(70);
    expect(b.sheltersActive).toBe(2);
  });

  it("le bilan des statistiques serveur prime sur la somme locale", () => {
    const dashStats = { casualties: { dead: 7, injured: 3, missing: 0 } } as DashStats;
    expect(buildOrsecBoard({ ...vide, dashStats, incidents: [{ casualties: { dead: 1, injured: 1, missing: 1 } }] }).casualties.dead).toBe(7);
  });

  it("organigramme, décisions et permanence : ceux du catalogue quand il en porte", () => {
    const org = [{ role: "COS", name: "Col. X" }];
    const b = buildOrsecBoard({ ...vide, catalog: { orsec: { org, decisions: [], duty: [] } as never } });
    expect(b.org).toEqual(org);
  });

  it("« — » pour une valeur sans source", () => {
    expect(orsecValue(null)).toBe("—");
    expect(orsecValue(42, " %")).toBe("42 %");
  });

  it("un réseau dont aucun établissement n'a déclaré son occupation n'a pas de charge", () => {
    expect(buildOrsecBoard({ ...vide, hospitals: [{ lits: 300, occ: 0 }] }).hospitalLoad).toBeNull();
  });
});
