import { describe, expect, it } from "vitest";
import { buildOrsecBoard, orsecValue, type OrsecBoardView } from "@/lib/orsec";
import type { DashStats } from "@/lib/types";

const vide = { alertLevel: 1 as const, dashStats: null, incidents: [], units: [], hospitals: [], shelters: [] };

describe("tableau ORSEC — sources réelles seulement", () => {
  it("station vide : zéros réels, « non renseigné » pour ce qui n'a pas de source, listes vides", () => {
    const b = buildOrsecBoard(vide);
    expect(b.planLevel).toBe(1);
    expect(b.casualties).toEqual({ dead: 0, injured: 0, infected: 0, contaminated: 0, missing: 0, total: 0 });
    expect(b.vehicles).toEqual({ engaged: null, available: null });
    expect(b.hospitalLoad).toBeNull();
    expect(b.sheltersActive).toBe(0);
    expect([b.org, b.decisions, b.duty]).toEqual([[], [], []]);
    // Sans tableau lu, l'état du plan est inconnu, pas « non déclenché ».
    expect(b.plan).toBeNull();
  });

  it("niveau, bilan, unités, effectifs, charge et abris viennent des données du poste", () => {
    const b = buildOrsecBoard({
      alertLevel: 4,
      dashStats: null,
      incidents: [
        { type: "earthquake", casualties: { dead: 2, injured: 5, missing: 1 } },
        // Les « blessés » d'une épidémie sans compteur dédié sont des infectés, comptés une fois.
        { type: "epidemic", casualties: { dead: 0, injured: 40, missing: 0 } },
        { type: "flood", casualties: { dead: 9, injured: 9, missing: 9 }, archived: true },
      ],
      units: [{ dispo: "deployed", eff: 120 }, { dispo: "ready", eff: 80 }, { dispo: "standby", eff: 40 }],
      hospitals: [{ lits: 100, occ: 60, reportedAt: "2026-12-01T08:00:00Z" }, { lits: 100, occ: 80, reportedAt: "2026-12-01T08:00:00Z" }, { lits: 500, occ: 0 }],
      shelters: [{}, {}],
    });
    expect(b.planLevel).toBe(4);
    expect(b.casualties).toEqual({ dead: 2, injured: 5, infected: 40, contaminated: 0, missing: 1, total: 48 });
    expect(b.units).toEqual({ engaged: 1, available: 1 });
    expect(b.personnel).toEqual({ engaged: 120, available: 80 });
    expect(b.hospitalLoad).toBe(70);
    expect(b.sheltersActive).toBe(2);
  });

  it("le bilan des statistiques serveur prime sur la somme locale", () => {
    const dashStats = { casualties: { dead: 7, injured: 3, missing: 0 } } as DashStats;
    expect(buildOrsecBoard({ ...vide, dashStats, incidents: [{ type: "flood", casualties: { dead: 1, injured: 1, missing: 1 } }] }).casualties.dead).toBe(7);
  });

  it("plan, organigramme, permanence et décisions viennent du tableau servi par /orsec", () => {
    const board: OrsecBoardView = {
      activation: { active: true, since: "2026-12-14T08:00:00Z", by: "sg1", byName: "Col. A. Idrissi" },
      organisation: [{ id: "P1", role: "COS", name: "Col. X" }],
      duty: [{ id: "P2", role: "Officier de permanence", name: "Cdt. Y" }],
      // La main courante arrive la plus récente d'abord.
      journal: [
        { id: "O-3", kind: "decision", at: "2026-12-14T09:30:00Z", author: "pct1", authorName: "Cdt. Z", text: "Ouvrir un second PMA" },
        { id: "O-2", kind: "decision", at: "2026-12-14T08:15:00Z", author: "sg1", authorName: "", text: "Évacuer le quartier nord" },
        { id: "O-1", kind: "activation", at: "2026-12-14T08:00:00Z", author: "sg1", authorName: "Col. A. Idrissi", text: "" },
      ],
      journalTotal: 3,
      canRecord: true,
      canManage: false,
      canOrganise: false,
    };
    const b = buildOrsecBoard({ ...vide, board });
    expect(b.plan).toEqual({ active: true, since: "2026-12-14T08:00:00Z", byName: "Col. A. Idrissi" });
    expect(b.org).toEqual([{ role: "COS", name: "Col. X" }]);
    expect(b.duty).toEqual([{ role: "Officier de permanence", name: "Cdt. Y" }]);
    // Décisions seules, dans l'ordre du temps ; le matricule quand le nom manque.
    expect(b.decisions.map((d) => [d.author, d.decision])).toEqual([
      ["sg1", "Évacuer le quartier nord"],
      ["Cdt. Z", "Ouvrir un second PMA"],
    ]);
    expect(b.decisions[0].time).not.toBe("");
  });

  it("plan levé : non déclenché, sans date tant qu'il ne l'a jamais été", () => {
    const board = { activation: { active: false }, organisation: [], duty: [], journal: [], journalTotal: 0, canRecord: false, canManage: false, canOrganise: false };
    expect(buildOrsecBoard({ ...vide, board }).plan).toEqual({ active: false, since: null, byName: null });
  });

  it("« — » pour une valeur sans source", () => {
    expect(orsecValue(null)).toBe("—");
    expect(orsecValue(42, " %")).toBe("42 %");
  });

  it("un réseau dont aucun établissement n'a déclaré son occupation n'a pas de charge", () => {
    expect(buildOrsecBoard({ ...vide, hospitals: [{ lits: 300, occ: 0 }] }).hospitalLoad).toBeNull();
  });
});
