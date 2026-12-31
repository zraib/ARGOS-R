import { describe, expect, it } from "vitest";
import { commanderOf, deployedOn, isOnline, isOnlineAs, responsibleOf } from "@/lib/responsibles";
import type { PresenceUser, Responsible } from "@/lib/types";

const list: Responsible[] = [
  { kind: "unit", entityId: "U2", role: "resp_unit", matricule: "s.bennani", nom: "Cdt. S. Bennani", grade: "Commandant" },
  { kind: "incident", entityId: "INC-2616", role: "pct_chef", matricule: "s.bennani", nom: "Cdt. S. Bennani", grade: "Commandant" },
  { kind: "hospital", entityId: "H2", role: "resp_hospital", matricule: "s.moutaouakil", nom: "Salma Moutaouakil" },
];
const online: PresenceUser[] = [{ matricule: "S.Bennani", role: "pct_chef", sessions: 2, since: "2026-09-10T08:00:00Z" }];

describe("qui tient quoi", () => {
  it("retrouve le titulaire d'une entité par nature et identifiant, sinon rien", () => {
    expect(responsibleOf(list, "unit", "U2")?.matricule).toBe("s.bennani");
    expect(responsibleOf(list, "hospital", "U2")).toBeUndefined();
    expect(responsibleOf(list, "shelter", "A1")).toBeUndefined();
  });
  it("une unité a un seul commandant : le compte qui la tient, sinon le nom de sa fiche", () => {
    expect(commanderOf(list, { id: "U2", cmdt: "Lt-Col. A. Tazi" })).toBe("Cdt. S. Bennani");
    expect(commanderOf(list, { id: "U3", cmdt: "Col. M. El Fassi" })).toBe("Col. M. El Fassi");
  });
  it("liste les postes déployés sur un incident", () => {
    expect(deployedOn(list, "INC-2616").map((r) => r.role)).toEqual(["pct_chef"]);
    expect(deployedOn(list, "INC-0000")).toEqual([]);
  });
  it("la présence se lit sur le matricule, sans égard à la casse", () => {
    expect(isOnline(online, "s.bennani")).toBe(true);
    expect(isOnline(online, "s.moutaouakil")).toBe(false);
  });
  it("connecté comme chef du PCT, un compte n'est pas en ligne comme équipe opérations", () => {
    expect(isOnlineAs(online, "s.bennani", "pct_chef")).toBe(true);
    expect(isOnlineAs(online, "s.bennani", "pct_operations")).toBe(false);
    expect(isOnlineAs(online, "s.bennani", "resp_unit")).toBe(false);
  });
});
