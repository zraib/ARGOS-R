import { describe, expect, it } from "vitest";
import { commandBoard, drawsOnRegion, fieldRegion, pressing, regionMeans } from "@/lib/command-board";
import type { Engagement } from "@/lib/store/shared";
import type { MeansDirectoryView } from "@/lib/registres";
import type { FieldHospital, Hospital, Incident, Mission, Unit } from "@/lib/types";

const inc = (id: string, region: string, more: Partial<Incident> = {}) => ({ id, region, titre: id, type: "seisme", sev: "medium", st: "prog", ll: [-8, 31], ...more }) as Incident;
const act = { by: "a.berrami", byName: "Colonel-major Berrami", at: "2026-12-31T08:00:00.000Z" };
const far = (name: string, more: object = {}) => ({ far: { activated: act, seats: [{ matricule: name, name, role: "far_chef" }], ...more } }) as Incident["command"];
const unit = (id: string, region: string, corps: string, more: Partial<Unit> = {}) => ({ id, nom: id, region, corps, dispo: "ready", readiness: 80, ll: [-8, 31], ...more }) as Unit;
const eng = (unitId: string, incidentId: string, mission?: Partial<Mission>) => ({ id: `M-${unitId}`, unitId, incidentId, reason: "", state: "accepted", at: act.at, ...(mission ? { mission } : {}) }) as Engagement;

const NONE = { units: [], engagements: [], needs: [], points: [] };

describe("le COIA coordonne ses PC FAR", () => {
  it("une ligne par opération ouverte, par région ; un PC FAR qui en conduit deux compte une fois", () => {
    const [marrakech] = commandBoard({
      ...NONE,
      incidents: [
        inc("INC-1", "Marrakech-Safi", { command: { ...far("Mansouri")!, tactical: [{ id: "PCT-1", zone: "Amizmiz", installed: act, seats: [] }] } }),
        inc("INC-2", "Marrakech-Safi", { command: far("Mansouri", { leadId: "INC-1" }) }),
        inc("INC-3", "Marrakech-Safi", { st: "closed" }),
      ],
    });
    expect(marrakech.fars).toBe(1);
    expect(marrakech.rows.map((r) => [r.incident.id, r.chief, r.leadId, r.zones])).toEqual([["INC-1", "Mansouri", undefined, ["Amizmiz"]], ["INC-2", "Mansouri", "INC-1", []]]);
  });

  it("ce qui attend le COIA passe devant, puis le critique que personne ne conduit", () => {
    const board = commandBoard({
      ...NONE,
      incidents: [
        inc("INC-1", "Casablanca-Settat", { command: far("Benjelloun") }),
        inc("INC-2", "Fès-Meknès", { sev: "high" }),
        inc("INC-3", "Souss-Massa"),
        inc("INC-4", "L'Oriental", { command: { requested: act } }),
      ],
    });
    expect(board.map((r) => r.region)).toEqual(["L'Oriental", "Fès-Meknès", "Casablanca-Settat", "Souss-Massa"]);
    expect(board[0].rows[0].state).toBe("requested");
    // Le reste se replie : ni critique, ni PC FAR, ni demande.
    expect(board.flatMap((r) => r.rows).filter(pressing).map((r) => r.incident.id)).toEqual(["INC-4", "INC-2", "INC-1"]);
  });

  it("compte les unités militaires, les demandes montées au COIA, les empêchements, et date le dernier point", () => {
    const [region] = commandBoard({
      incidents: [inc("INC-1", "Marrakech-Safi", { command: far("Mansouri") })],
      units: [unit("U2", "Marrakech-Safi", "far"), unit("U7", "Marrakech-Safi", "pc")],
      engagements: [eng("U2", "INC-1", { state: "accepted", impediments: [{ by: "x", at: act.at, reason: "Route coupée" }] as Mission["impediments"] }), eng("U7", "INC-1")],
      needs: [{ incidentId: "INC-1", level: "coia", status: "open" }, { incidentId: "INC-1", level: "far", status: "open" }, { incidentId: "INC-1", level: "coia", status: "served" }],
      points: [{ incidentId: "INC-1", at: "2026-12-31T09:00:00.000Z" }, { incidentId: "INC-1", at: "2026-12-31T11:00:00.000Z" }],
    });
    expect(region.rows[0]).toMatchObject({ units: 1, waiting: 1, blocked: 1, pointAt: "2026-12-31T11:00:00.000Z" });
  });
});

describe("la Place d'Armes met ses moyens à la disposition du PC FAR", () => {
  const hospital = (id: string, region: string, kind: string, more: Partial<Hospital> = {}) => ({ id, nom: id, region, kind, lits: 100, occ: 60, reserved: 5, rea: 0, reaOcc: 0, reportedAt: act.at, ll: [-8, 31], ...more }) as Hospital;

  it("montre les unités, le parc et les hôpitaux MILITAIRES de la région ; ce qui peut partir d'abord", () => {
    const means = {
      vehicles: [
        { id: "V1", holderKind: "unit", holderId: "U2", status: "available", engagement: null },
        { id: "V2", holderKind: "unit", holderId: "U2", status: "maintenance", engagement: null },
        { id: "V3", holderKind: "hospital", holderId: "U2", status: "available", engagement: null },
      ],
      stock: [
        { id: "E1", unitId: "U2", stock: 4, threshold: 6, cond: "ok" },
        { id: "E2", unitId: "U2", stock: 9, threshold: 2, cond: "oos" },
      ],
    } as unknown as MeansDirectoryView;
    const has = regionMeans("Marrakech-Safi", {
      units: [unit("U1", "Marrakech-Safi", "far"), unit("U2", "Marrakech-Safi", "far"), unit("U7", "Marrakech-Safi", "pc"), unit("U5", "L'Oriental", "far")],
      incidents: [inc("INC-1", "Marrakech-Safi", { responders: { units: ["U1"], hospitals: [] } as unknown as Incident["responders"] })],
      engagements: [],
      hospitals: [hospital("H4", "Marrakech-Safi", "mil"), hospital("HC1", "Marrakech-Safi", "civ"), hospital("H1", "Rabat-Salé-Kénitra", "mil", { ll: [-6.8, 34] })],
      fields: [
        { id: "FH-1", nom: "FH-1", hid: "H4", kind: "mil_field", cap: 40, occ: 10, reserved: 0, ll: [-6.8, 34] },
        { id: "FH-4", nom: "FH-4", hid: "", kind: "civ_field", cap: 40, occ: 10, reserved: 0, ll: [-8, 31] },
      ] as unknown as FieldHospital[],
      means,
    });
    expect(has.units.map((u) => [u.unit.id, u.free, u.serves])).toEqual([["U2", true, []], ["U1", false, ["INC-1"]]]);
    expect(has.units[0]).toMatchObject({ vehicles: { free: 1, total: 2 }, items: { ready: 1, low: 1 } });
    // Libres : armés moins occupés moins réservés.
    expect(has.hospitals).toEqual([
      { id: "H4", name: "H4", field: false, beds: 100, free: 35 },
      { id: "FH-1", name: "FH-1", field: true, beds: 40, free: 30 },
    ]);
  });

  it("un hôpital de campagne sans rattachement est de la région de l'hôpital le plus proche", () => {
    const all = [hospital("H4", "Marrakech-Safi", "mil"), hospital("H1", "Rabat-Salé-Kénitra", "mil", { ll: [-6.8, 34] })];
    expect(fieldRegion({ hid: "", ll: [-6.9, 33.9] }, all)).toBe("Rabat-Salé-Kénitra");
  });

  it("le PC FAR et ceux qui sont au-dessus lisent ces moyens ; ni un civil, ni le PC tactique, ni un responsable", () => {
    expect((["coia", "place_arme", "far_chef", "far_logistique"] as const).every(drawsOnRegion)).toBe(true);
    expect((["wali", "pco_operations", "interieur", "pct_chef", "resp_unit"] as const).some(drawsOnRegion)).toBe(false);
  });
});
