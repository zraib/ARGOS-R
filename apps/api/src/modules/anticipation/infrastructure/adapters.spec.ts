import { AccountVigilAlerts, PROVINCES, StationRegisters } from "@/modules/anticipation/infrastructure/adapters";
import type { Warning } from "@/modules/anticipation/domain/vigil";
import { REGIONS } from "@/shared/regions";

type Accounts = ConstructorParameters<typeof AccountVigilAlerts>[0];
const NORTH = "Tanger-Tétouan-Al Hoceïma";
const warning = (region: string, hazard: Warning["hazard"], level: 3 | 4, from = "2027-01-03"): Warning => ({ region, hazard, level, peak: { date: from, from, province: "Larache", measure: "rain", value: 90 } });

function alerts() {
  const push = jest.fn();
  const emit = jest.fn();
  const users = {
    listByRole: (r: string) => (r === "coia" ? [{ matricule: "COIA.1" }] : r === "interieur" ? [{ matricule: "int.1" }] : []),
    listByRegion: (r: string) => (r === NORTH ? [{ matricule: "wali.nord" }, { matricule: "coia.1" }] : []),
  } as unknown as Accounts;
  return { made: new AccountVigilAlerts(users, { push }, { emit }), push, emit };
}

describe("Ceux que la vigie prévient", () => {
  it("le pays et la région concernée, une fois chacun", () => {
    const { made, push } = alerts();
    made.warn([warning(NORTH, "rain", 3), warning("Souss-Massa", "heat", 3)]);
    expect(push.mock.calls.map(([to]) => to)).toEqual([["coia.1", "int.1", "wali.nord"], ["coia.1", "int.1"]]);
  });

  it("une alerte par région, le plus grave d'abord", () => {
    const { made, push } = alerts();
    made.warn([warning(NORTH, "rain", 3), warning(NORTH, "flood", 4, "2027-01-04")]);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0][1]).toMatchObject({ kind: "watch", region: NORTH, level: 4, hazards: [{ hazard: "flood", date: "2027-01-04" }, { hazard: "rain" }] });
  });

  it("dit aux postes ouverts de relire le tableau", () => {
    const { made, emit } = alerts();
    made.changed();
    expect(emit).toHaveBeenCalledWith({ kind: "anticipation" });
  });
});

describe("Registres lus par l'anticipation", () => {
  const registers = new StationRegisters(
    {
      listHospitals: () => [{ id: "H1", nom: "A", ville: "Larache", ll: [-6, 35], lits: 100, occ: 120, reportedAt: "x" }, { id: "H2", nom: "B", ville: "Larache", ll: [-6, 35], lits: 50, occ: 0 }],
      listShelters: () => [{ id: "S1", nom: "C", ville: "Larache", ll: [-6, 35], capacity: 30, occupants: 10 }],
      listUnits: () => [{ id: "U1", nom: "D", ville: "Larache", ll: [-6, 35], eff: 80, dispo: "deployed" }],
      listIncidents: () => [{ id: "I1", titre: "Ouverte", st: "active", ll: [-6, 35] }, { id: "I2", titre: "Close", st: "closed", ll: [-6, 35] }, { id: "I3", titre: "Archivée", st: "active", archived: true, ll: [-6, 35] }],
      regionOfEntity: () => NORTH,
    } as unknown as ConstructorParameters<typeof StationRegisters>[0],
    { facts: () => [{ id: "P", name: "NRBC et crue", active: true, triggered: false, hazards: ["nrbc", "flood"], regions: [] }] },
  );

  it("un hôpital plein n'a pas de lits négatifs ; muet, il n'est pas compté ; engagée, une unité n'est pas prête", () => {
    expect(registers.sites().map((s) => [s.id, s.free, s.counted])).toEqual([["H1", 0, true], ["H2", 50, false], ["S1", 20, true], ["U1", 0, false]]);
  });

  it("ne garde que les opérations ouvertes, et que les aléas suivis par la veille", () => {
    expect(registers.operations().map((o) => o.id)).toEqual(["I1"]);
    expect(registers.plans()[0].hazards).toEqual(["flood"]);
  });

  it("le territoire compte 75 provinces et préfectures dans douze régions", () => {
    expect(PROVINCES).toHaveLength(75);
    expect(new Set(PROVINCES.map((p) => p.region))).toEqual(new Set(REGIONS));
  });
});
