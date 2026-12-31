import { restedDomain, restedFieldHospitals, restedFieldStock, restedPlans, restedRoster } from "@/modules/exercises/domain/starting-means";

describe("Départ « avec nos moyens »", () => {
  it("garde les moyens, rend ce qui était engagé, ne laisse passer aucune personne prise en charge", () => {
    const out = restedDomain({
      demo: true,
      units: [{ id: "U1", nom: "Génie", dispo: "deployed", seeded: true }, { id: "U2", dispo: "unavailable" }],
      hospitals: [{ id: "H1", lits: 80, reserved: 3 }],
      shelters: [{ id: "AB-01", incidentId: "INC-1", capacity: 500, occupants: 120, adults: 90, children: 20, elderly: 10, needs: "Eau", needItems: [{ k: 1 }] }],
      morgues: [{ id: "MM1", deployment: { incidentId: "INC-1" } }],
      incidents: [{ id: "INC-1" }],
      victims: [{ id: "V1", nom: "Nom réel" }],
      mortuaryRecords: [{ id: "C1", nom: "Nom réel" }],
      feed: [{ txt: "Nom réel" }],
      posts: [{ id: "P1" }],
    });
    expect(out.units).toEqual([{ id: "U1", nom: "Génie", dispo: "ready" }, { id: "U2", dispo: "unavailable" }]);
    expect(out.hospitals).toEqual([{ id: "H1", lits: 80 }]);
    expect(out.shelters).toEqual([{ id: "AB-01", capacity: 500, occupants: 0, adults: 0, children: 0, elderly: 0, needs: "", needItems: [] }]);
    expect(out.morgues).toEqual([{ id: "MM1", deployment: null }]);
    expect(out).toMatchObject({ demo: false, incidents: [], victims: [], mortuaryRecords: [], posts: [], feed: [] });
    expect(JSON.stringify(out)).not.toContain("Nom réel");
  });

  it("libère le personnel et les véhicules, sans leur histoire", () => {
    const out = restedRoster({
      members: [{ id: "M1", engagement: { incidentId: "INC-1" }, status: "deployed", history: [1] }, { id: "M2", engagement: null, status: "leave", history: [] }],
      vehicles: [{ id: "V1", engagement: null, status: "engaged", history: [2] }],
    });
    expect(out.members).toEqual([{ id: "M1", engagement: null, status: "available", history: [] }, { id: "M2", engagement: null, status: "leave", history: [] }]);
    expect(out.vehicles).toEqual([{ id: "V1", engagement: null, status: "available", history: [] }]);
  });

  it("les hôpitaux de campagne restent montés et vides, leur stock compté, les plans levés", () => {
    expect(restedFieldHospitals({ hospitals: [{ id: "FH-1", incidentId: "INC-1", occ: 12, beds: 40, history: [1] }] }).hospitals).toEqual([{ id: "FH-1", occ: 0, beds: 40, history: [] }]);
    expect(restedFieldStock({ items: [{ id: "S1", qty: 4 }], slips: [{ id: "B1" }] })).toMatchObject({ items: [{ id: "S1", qty: 4 }], slips: [] });
    expect(restedPlans({ items: [{ id: "PL-1", triggered: { at: "x" } }] }).items).toEqual([{ id: "PL-1", triggered: null }]);
  });

  it("un état absent ou illisible ne donne rien, sans échouer", () => {
    expect(restedDomain({})).toMatchObject({ units: [], incidents: [] });
    expect(restedRoster({ members: "?" })).toMatchObject({ members: [], vehicles: [] });
  });
});
