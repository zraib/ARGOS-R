import { describe, expect, it } from "vitest";
import { latestPoints, latestReports, type PointsBoardView } from "@/lib/points";
import type { Sitrep } from "@/lib/sitreps";

const point = (id: string, audience: "coia" | "civil", incidentId = "INC-1") => ({ id, audience, incidentId }) as PointsBoardView["points"][number];
const report = (id: string, entityId: string, state: Sitrep["state"], incidentIds?: string[]) => ({ id, entityKind: "unit", entityId, state, incidentIds }) as Sitrep;

describe("points d'une opération", () => {
  it("garde le dernier point de chaque lecteur, et rien d'une autre opération", () => {
    const board = { writesFor: [], points: [point("PS-4", "civil"), point("PS-3", "coia", "INC-2"), point("PS-2", "coia"), point("PS-1", "coia")] };
    expect(latestPoints(board, "INC-1").map((p) => p.id)).toEqual(["PS-2", "PS-4"]);
    expect(latestPoints(null, "INC-1")).toEqual([]);
  });

  it("reprend le dernier compte rendu de chaque entité de l'opération, les plus graves d'abord", () => {
    const reports = [
      report("S5", "U1", "nominal", ["INC-1"]),
      report("S4", "U2", "overwhelmed", ["INC-1", "INC-2"]),
      report("S3", "U1", "overwhelmed", ["INC-1"]),
      report("S2", "U3", "strained", ["INC-2"]),
      report("S1", "U4", "strained"),
    ];
    expect(latestReports(reports, "INC-1").map((r) => r.id)).toEqual(["S4", "S5"]);
  });
});
