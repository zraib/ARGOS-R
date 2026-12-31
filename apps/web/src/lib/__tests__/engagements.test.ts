import { describe, expect, it } from "vitest";
import { commitmentsOf, engagementsFromMissions, onSiteOf, pendingImpediment, unitsInPlace, unitsOn } from "@/lib/engagements";
import type { Incident, Mission } from "@/lib/types";

const order = (id: string, unitId: string, state: Mission["state"], issuedAt: string, etaMin?: number): Mission => ({
  id,
  kind: "order",
  incidentId: "INC-1",
  label: `${unitId} — appui`,
  from: { role: "pct_chef", userId: "M-1" },
  to: { role: "resp_unit", entity: unitId },
  state,
  milestones: [],
  payload: { kind: "order", unitId, ...(etaMin !== undefined ? { etaMin } : {}) },
  issuedAt,
  updatedAt: issuedAt,
  gestures: [],
});

describe("engagements lus sur les missions « ordre »", () => {
  it("une unité arrivée sur zone part de là, plus de sa garnison", () => {
    const arrived: Mission = { ...order("M1", "U1", "in_progress", "2026-01-01T10:00:00Z"), milestones: [{ key: "on_site", at: "2026-01-01T11:00:00Z", by: "x" }] };
    const e = engagementsFromMissions([arrived, order("M2", "U2", "in_progress", "2026-01-01T10:00:00Z")]);
    expect(["U1", "U2", "U3"].map((id) => onSiteOf(id, e))).toEqual(["INC-1", undefined, undefined]);
    const units = ["U1", "U2"].map((id) => ({ id, ll: [-5, 34] as [number, number] }));
    expect(unitsInPlace(units, [{ id: "INC-1", ll: [-8, 31] }], e).map((u) => u.ll)).toEqual([[-8, 31], [-5, 34]]);
  });

  it("ne garde que les ordres ouverts", () => {
    const e = engagementsFromMissions([
      order("M1", "U1", "issued", "2026-01-01T10:00:00Z"),
      order("M2", "U2", "in_progress", "2026-01-01T10:00:00Z"),
      order("M3", "U3", "cancelled", "2026-01-01T10:00:00Z"),
      order("M4", "U4", "completed", "2026-01-01T10:00:00Z"),
      order("M5", "U5", "declined", "2026-01-01T10:00:00Z"),
    ]);
    expect(e.map((x) => x.unitId).sort()).toEqual(["U1", "U2"]);
  });

  it("un engagement par unité : l'ordre le plus récent", () => {
    const [e, ...rest] = engagementsFromMissions([
      order("ancien", "U1", "accepted", "2026-01-01T08:00:00Z"),
      order("recent", "U1", "issued", "2026-01-01T09:00:00Z", 42),
    ]);
    expect(rest).toEqual([]);
    expect(e).toMatchObject({ id: "recent", unitId: "U1", incidentId: "INC-1", state: "issued", etaMin: 42 });
    expect(e.at).toBe("2026-01-01T09:00:00Z");
  });

  it("ignore les demandes de moyens et les transferts", () => {
    const req = { ...order("R1", "U1", "issued", "2026-01-01T08:00:00Z"), kind: "resource_request", payload: { kind: "resource_request", capability: "eau", urgency: "high" } } as Mission;
    expect(engagementsFromMissions([req])).toEqual([]);
  });
});

describe("unités au travail — la fiche de l'incident et les ordres, une seule règle", () => {
  const incident = (id: string, unites: string[], st = "progress") => ({ id, st, responders: { units: unites, hospitals: [] } }) as unknown as Incident;
  const ordres = engagementsFromMissions([order("M1", "U9", "accepted", "2026-01-01T10:00:00Z"), order("M2", "U1", "issued", "2026-01-01T09:00:00Z")]);

  it("compte chaque unité une fois, qu'elle vienne de la fiche, d'un ordre ou des deux", () => {
    expect(unitsOn(incident("INC-1", ["U1", "U2"]), ordres)).toEqual(["U1", "U2", "U9"]);
    expect(unitsOn(incident("INC-2", ["U3"]), ordres)).toEqual(["U3"]);
  });

  it("une ligne par unité : les incidents actifs où elle sert, et son ordre ouvert", () => {
    const lignes = commitmentsOf([incident("INC-1", ["U1", "U2"]), incident("INC-2", ["U2"]), incident("INC-3", ["U4"], "closed")], ordres);
    expect(lignes.map((l) => [l.unitId, l.incidentIds, l.order?.id])).toEqual([
      ["U9", ["INC-1"], "M1"],
      ["U1", ["INC-1"], "M2"],
      ["U2", ["INC-1", "INC-2"], undefined],
    ]);
  });
});

describe("un empêchement attend une décision (ADR 0046)", () => {
  const bloque = (id: string, unitId: string, over: Partial<Mission> = {}): Mission => ({
    ...order(id, unitId, "issued", "2026-01-01T10:00:00Z"),
    impediments: [{ reason: "Route coupée", at: "2026-01-01T10:05:00Z", by: "r.m1" }],
    ...over,
  });

  it("tranché, levé, ou l'ordre clos : il n'attend plus", () => {
    expect(pendingImpediment(bloque("M1", "U1"))?.reason).toBe("Route coupée");
    expect(pendingImpediment(bloque("M1", "U1", { state: "cancelled" }))).toBeUndefined();
    expect(pendingImpediment(bloque("M1", "U1", { impediments: [{ reason: "x", at: "", by: "", decision: { verdict: "maintained", at: "", by: "" } }] }))).toBeUndefined();
    expect(pendingImpediment(order("M1", "U1", "issued", "2026-01-01T10:00:00Z"))).toBeUndefined();
  });

  it("l'unité empêchée passe devant les autres", () => {
    const eng = engagementsFromMissions([order("M1", "U1", "in_progress", "2026-01-01T11:00:00Z"), bloque("M2", "U2")]);
    expect(commitmentsOf([], eng).map((c) => c.unitId)).toEqual(["U2", "U1"]);
  });
});
