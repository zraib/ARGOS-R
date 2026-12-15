import { describe, expect, it } from "vitest";
import { engagementsFromMissions } from "@/lib/engagements";
import type { Mission } from "@/lib/types";

const order = (id: string, unitId: string, state: Mission["state"], issuedAt: string, etaMin?: number): Mission => ({
  id,
  kind: "order",
  incidentId: "INC-1",
  label: `${unitId} — appui`,
  from: { role: "tacom", userId: "M-1" },
  to: { role: "resp_unit", entity: unitId },
  state,
  milestones: [],
  payload: { kind: "order", unitId, ...(etaMin !== undefined ? { etaMin } : {}) },
  issuedAt,
  updatedAt: issuedAt,
});

describe("engagements lus sur les missions « ordre »", () => {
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
    expect(e).toMatchObject({ id: "recent", unitId: "U1", incidentId: "INC-1", state: "issued", issuer: "M-1", etaMin: 42 });
    expect(e.at).toBe("2026-01-01T09:00:00Z");
  });

  it("ignore les demandes de moyens et les transferts", () => {
    const req = { ...order("R1", "U1", "issued", "2026-01-01T08:00:00Z"), kind: "resource_request", payload: { kind: "resource_request", capability: "eau", urgency: "high" } } as Mission;
    expect(engagementsFromMissions([req])).toEqual([]);
  });
});
