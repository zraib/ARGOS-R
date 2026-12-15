import { computeStats, type DomainSnapshot } from "@/modules/domain/domain.analytics";
import type { Hospital, Incident } from "@/modules/domain/domain.types";

// ============================================================================
// Tableau de bord : aucun chiffre inventé.
//
// La série sur 30 jours ne compte que les dates réelles des incidents ; un
// hôpital qui n'a rien déclaré n'a pas de taux d'occupation. L'analytique de
// la station a ses tests dans `modules/analytics`.
// ============================================================================

const NOW = new Date(2026, 11, 1, 15, 0); // 1er décembre 2026, 15 h (heure locale)
const ilYa = (jours: number, heure = 10) => new Date(2026, 11, 1 - jours, heure, 0).toISOString();

const incident = (id: string, over: Partial<Incident> = {}): Incident => ({
  id,
  type: "seisme",
  titre: id,
  region: "Casablanca-Settat",
  sev: "medium",
  st: "open",
  time: "10:00",
  x: 0,
  y: 0,
  ll: [-7.6, 33.6],
  ...over,
});

const hopital = (id: string, over: Partial<Hospital> = {}): Hospital => ({
  id,
  nom: `Hôpital ${id}`,
  ville: "Rabat",
  kind: "civ",
  lits: 100,
  occ: 0,
  rea: 10,
  reaOcc: 0,
  staff: 0,
  amb: 0,
  heli: 0,
  x: 0,
  y: 0,
  ll: [-6.8, 34],
  ...over,
});

const snap = (over: Partial<DomainSnapshot> = {}): DomainSnapshot => ({ incidents: [], units: [], hospitals: [], equipment: [], ...over });

describe("computeStats — évolution sur 30 jours", () => {
  it("compte les déclarations et clôtures à leur date réelle, et laisse de côté les incidents sans date", () => {
    const s = computeStats(
      snap({
        incidents: [
          incident("A", { createdAt: ilYa(0) }),
          incident("B", { createdAt: ilYa(0, 8) }),
          incident("C", { createdAt: ilYa(2), st: "closed", closedAt: ilYa(1) }),
          incident("D", { createdAt: ilYa(45) }), // hors fenêtre
          incident("E"), // sans date
        ],
      }),
      NOW,
    );
    expect(s.evolution).toHaveLength(30);
    expect(s.evolution[29]).toEqual({ d: "01/12", opened: 2, closed: 0 });
    expect(s.evolution[28]).toEqual({ d: "30/11", opened: 0, closed: 1 });
    expect(s.evolution[27]).toEqual({ d: "29/11", opened: 1, closed: 0 });
    expect(s.evolution.reduce((n, j) => n + j.opened, 0)).toBe(3);
    expect(s.undated).toBe(1);
  });

  it("sans incident, la série est plate : plus de pic simulé", () => {
    const s = computeStats(snap(), NOW);
    expect(s.evolution.every((j) => j.opened === 0 && j.closed === 0)).toBe(true);
    expect(s.undated).toBe(0);
  });

  it("un hôpital qui n'a rien déclaré n'a pas de taux : null, et passe après les autres", () => {
    const s = computeStats(
      snap({
        hospitals: [
          hopital("H-NON"),
          hopital("H-50", { occ: 50, reaOcc: 5, reportedAt: ilYa(0) }),
          hopital("H-90", { occ: 90, reportedAt: ilYa(0) }),
          hopital("H-MIL", { kind: "mil" }),
        ],
      }),
      NOW,
    );
    expect(s.hospitals.map((h) => [h.id, h.occPct, h.icuPct])).toEqual([
      ["H-MIL", null, null],
      ["H-90", 90, 0],
      ["H-50", 50, 50],
      ["H-NON", null, null],
    ]);
  });
});
