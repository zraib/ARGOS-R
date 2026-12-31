import type { TriagePointView, TriageVictimView } from "@/modules/triage/application/triage.service";
import { composeCareChain, type CareChainFacts } from "@/modules/incident-dashboard/care-chain";

const NOW = new Date("2026-12-31T10:00:00Z");
const at = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();

const point = (id: string, over: Partial<TriagePointView> = {}): TriagePointView => ({
  id, name: `Point ${id}`, open: true, incidentId: "INC-1", createdAt: at(200), by: "x", byName: "X", updatedAt: at(200), canKeep: false, ...over,
});

const H4 = { kind: "hospital" as const, id: "H4", nom: "Hôpital Avicenne" };
const FH1 = { kind: "field_hospital" as const, id: "FH-1", nom: "HMC Amizmiz" };

let seq = 0;
const victim = (over: Partial<TriageVictimView> = {}): TriageVictimView => {
  seq += 1;
  return {
    id: `TV-${seq}`, tag: `T-${seq}`, color: "yellow", pointId: "TP-1", stage: "site", destination: "", note: "", triagedAt: at(90), by: "x", byName: "X",
    updatedAt: at(90), history: [], pointName: "Point TP-1", incidentId: "INC-1", gestures: [], ...over,
  } as TriageVictimView;
};
const bed = (site: typeof H4 | typeof FH1, state: "asked" | "reserved", min = 5) => ({ ...site, state, at: at(min), by: "x", byName: "X" });

const facts = (over: Partial<CareChainFacts> = {}): CareChainFacts => ({
  incident: { id: "INC-1", titre: "Séisme", open: true },
  toCare: 40,
  declaredDead: 0,
  now: NOW,
  units: [],
  points: [point("TP-1")],
  victims: [],
  sites: [
    { ...H4, ville: "Marrakech", side: "military", beds: 200, free: 12, icuFree: 2 },
    { ...FH1, ville: "Amizmiz", side: "military", beds: 60, free: 0, icuFree: null },
    { kind: "hospital", id: "H9", nom: "Hôpital sans rapport", ville: "Tanger", beds: 100, free: 50, icuFree: 1 },
  ],
  namedSites: [],
  namedMorgues: [],
  morgues: [{ id: "M1", nom: "Morgue régionale", ville: "Marrakech", mobile: false, capacity: 40, free: 30 }],
  bodies: [],
  shelters: [],
  ...over,
});

describe("chaîne de prise en charge d'une opération", () => {
  it("ne montre que les pièces de l'opération, et relie les victimes à l'établissement qui les attend ou les a reçues", () => {
    const v = composeCareChain(
      facts({
        victims: [
          victim({ stage: "hospital", admitted: H4, destination: H4.nom }),
          victim({ stage: "evacuating", bed: bed(H4, "reserved"), destination: H4.nom }),
          victim({ color: "red", bed: bed(FH1, "asked") }),
          victim({ bed: bed(H4, "reserved") }),
          victim({ stage: "released" }),
          victim({ color: "black" }),
        ],
      }),
    );
    expect(v.sites.map((s) => [s.id, s.asked, s.reserved, s.coming, s.admitted])).toEqual([["H4", 0, 1, 1, 1], ["FH-1", 1, 0, 0, 0]]);
    expect(v.flows).toEqual([
      { from: "point:TP-1", to: "hospital:H4", asked: 0, reserved: 1, coming: 1, arrived: 1 },
      { from: "point:TP-1", to: "field_hospital:FH-1", asked: 1, reserved: 0, coming: 0, arrived: 0 },
    ]);
    expect(v.totals).toEqual({ tagged: 6, onSite: 2, asked: 1, reserved: 1, coming: 1, admitted: 1, released: 1, dead: 1 });
    expect(v.points[0]).toMatchObject({ onSite: 2, waiting: 0, released: 1, colors: { red: 1, yellow: 4, green: 0, black: 1 } });
  });

  it("un hôpital de campagne déployé pour l'opération y paraît avant son premier blessé", () => {
    const [h4, fh1] = facts().sites;
    expect(composeCareChain(facts({ sites: [h4, { ...fh1, serves: true }] })).sites).toMatchObject([{ key: "field_hospital:FH-1", named: true, coming: 0, admitted: 0 }]);
  });

  it("une victime soignée en hôpital de campagne repart de là", () => {
    const v = composeCareChain(facts({ victims: [victim({ stage: "hospital", admitted: FH1, bed: bed(H4, "asked") }), victim({ stage: "evacuating", admitted: FH1, bed: bed(H4, "reserved") })] }));
    expect(v.flows).toEqual([
      { from: "point:TP-1", to: "field_hospital:FH-1", asked: 0, reserved: 0, coming: 0, arrived: 1 },
      { from: "field_hospital:FH-1", to: "hospital:H4", asked: 1, reserved: 0, coming: 1, arrived: 0 },
    ]);
  });

  it("un établissement nommé sur la fiche est là avant la première victime ; un nom sans numéro reste un nom", () => {
    const v = composeCareChain(facts({ namedSites: ["H9"], victims: [victim({ stage: "hospital", admitted: { ...H4, id: "", nom: "Hôpital militaire" } }), victim({ stage: "hospital", destination: "Clinique" })] }));
    expect(v.sites.map((s) => [s.key, s.id, s.named, s.beds])).toEqual([
      ["named:Clinique", "", false, null],
      ["named:Hôpital militaire", "", false, null],
      ["hospital:H9", "H9", true, 100],
    ]);
    expect(v.flows).toHaveLength(2);
  });

  it("les corps viennent de l'hôpital qui les a annoncés, attendus puis reçus", () => {
    const v = composeCareChain(
      facts({ victims: [victim({ stage: "hospital", admitted: H4 })], bodies: [{ mid: "M1", expected: true, identified: false, from: "hospital:H4" }, { mid: "M1", expected: false, identified: true }] }),
    );
    expect(v.morgues).toEqual([expect.objectContaining({ id: "M1", bodies: 1, expected: 1, identified: 1, free: 30 })]);
    expect(v.flows.at(-1)).toEqual({ from: "hospital:H4", to: "morgue:M1", asked: 0, reserved: 0, coming: 1, arrived: 0 });
  });

  it("un hôpital qui n'a plus que ses morts reste sur la chaîne, le temps que la morgue les ait", () => {
    const v = composeCareChain(facts({ bodies: [{ mid: "M1", expected: true, identified: false, from: "hospital:H4" }, { mid: "M1", expected: true, identified: false, from: "hospital:H99" }] }));
    expect(v.sites).toMatchObject([{ key: "hospital:H4", named: false, admitted: 0 }]);
    expect(v.flows).toEqual([expect.objectContaining({ from: "hospital:H4", to: "morgue:M1", coming: 1 })]);
  });

  it("dit ce qui manque, le plus grave d'abord", () => {
    const v = composeCareChain(
      facts({
        units: [{ key: "unit:U1", id: "U1", nom: "7e RA", side: "military", eff: 90, state: "impeded" }],
        victims: [victim({ color: "red" }), victim({ color: "red", bed: bed(FH1, "asked", 14) }), victim({ color: "black" })],
        shelters: [{ key: "shelter:AB-1", id: "AB-1", nom: "Lycée", ville: "Asni", capacity: 100, occupants: 100, supplies: "critical" }],
      }),
    );
    expect(v.gaps).toEqual([
      { kind: "waiting_red", level: "now", count: 1, keys: ["point:TP-1"], nom: "Point TP-1" },
      { kind: "late_answer", level: "now", count: 1, keys: ["field_hospital:FH-1"], nom: "HMC Amizmiz", minutes: 14 },
      { kind: "unit_impeded", level: "now", count: 1, keys: ["unit:U1"], nom: "7e RA" },
      { kind: "site_full", level: "soon", count: 1, keys: ["field_hospital:FH-1"], nom: "HMC Amizmiz" },
      { kind: "bodies_waiting", level: "soon", count: 1, keys: ["point:TP-1"], nom: "Point TP-1" },
      { kind: "no_morgue", level: "soon", count: 1, keys: [] },
      { kind: "shelter_full", level: "soon", count: 1, keys: ["shelter:AB-1"], nom: "Lycée" },
      { kind: "shelter_supplies", level: "soon", count: 1, keys: ["shelter:AB-1"], nom: "Lycée" },
    ]);
  });

  it("sans point ouvert, des blessés déclarés manquent de tri ; une opération close ne demande plus rien", () => {
    expect(composeCareChain(facts({ points: [point("TP-1", { open: false })] })).gaps).toEqual([{ kind: "no_point", level: "soon", count: 40, keys: [] }]);
    expect(composeCareChain(facts({ points: [], toCare: 0 })).gaps).toEqual([]);
    expect(composeCareChain(facts({ incident: { id: "INC-1", titre: "", open: false }, points: [], declaredDead: 4 })).gaps).toEqual([]);
  });
});
