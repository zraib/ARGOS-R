import { describe, expect, it } from "vitest";
import { isFireType, isFloodType, isSimulable } from "@/lib/derive";

// Le second chiffre de la section Simulation sur l'accueil : les incidents
// qu'au moins un simulateur sait reprendre.

describe("incidents simulables", () => {
  it("reconnaît les feux et les crues par leur type, en français comme en anglais", () => {
    expect(isFireType("feu_foret")).toBe(true);
    expect(isFireType("Incendie urbain")).toBe(true);
    expect(isFireType("wildfire")).toBe(true);
    expect(isFloodType("inondation")).toBe(true);
    expect(isFloodType("crue")).toBe(true);
    expect(isFloodType("flood")).toBe(true);
    expect(isFireType("accident_route")).toBe(false);
    expect(isFloodType("accident_route")).toBe(false);
  });

  it("retient panache chimique, feu et crue, et rien d'autre", () => {
    expect(isSimulable({ type: "fuite", nrbc: { family: "C" } })).toBe(true);
    expect(isSimulable({ type: "feu_foret" })).toBe(true);
    expect(isSimulable({ type: "inondation" })).toBe(true);
    expect(isSimulable({ type: "fuite", nrbc: { family: "R" } })).toBe(false);
    expect(isSimulable({ type: "accident_route" })).toBe(false);
  });

  it("un panache archivé ne compte plus", () => {
    expect(isSimulable({ type: "fuite", archived: true, nrbc: { family: "C" } })).toBe(false);
  });
});
