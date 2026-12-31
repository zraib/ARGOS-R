import { describe, expect, it } from "vitest";
import { leadInitials, leadPatch, leadText, ledBy, rankCandidates, type LeadCandidate } from "@/lib/leads";

const c = (matricule: string, nom: string, roles: string[], grade?: string): LeadCandidate =>
  ({ matricule, nom, roles, ...(grade ? { grade } : {}) }) as LeadCandidate;

const LIST: LeadCandidate[] = [
  c("t.alaoui", "Tarik Alaoui", ["pct_chef"], "Commandant"),
  c("n.fassi", "Nadia Fassi", ["resp_unit"], "Capitaine"),
  c("s.moutaouakil", "Saïd Moutaouakil", ["resp_hospital"], "Médecin-colonel"),
  c("a.benali", "Amine Benali", ["pco_operations"]),
  c("w.sbai", "Wafaa Sbai", ["resp_field_hospital"], "Médecin-commandant"),
  c("h.elidrissi", "Hajar El Idrissi", ["resp_shelter"]),
];

describe("responsable désigné : chercher et ranger les comptes", () => {
  it("chaque mot tapé doit se trouver dans le grade, le nom ou le matricule, sans accents", () => {
    expect(rankCandidates(LIST, "said", "hospital").map((x) => x.matricule)).toEqual(["s.moutaouakil"]);
    expect(rankCandidates(LIST, "capitaine fassi", "unit").map((x) => x.matricule)).toEqual(["n.fassi"]);
    expect(rankCandidates(LIST, "t.al", "unit").map((x) => x.matricule)).toEqual(["t.alaoui"]);
    expect(rankCandidates(LIST, "personne", "unit")).toEqual([]);
  });

  it("le profil qui tient d'ordinaire la capacité passe en tête, puis l'ordre alphabétique", () => {
    expect(rankCandidates(LIST, "", "unit").map((x) => x.matricule)).toEqual(["n.fassi", "a.benali", "h.elidrissi", "s.moutaouakil", "t.alaoui", "w.sbai"]);
    expect(rankCandidates(LIST, "", "field_hospital")[0].matricule).toBe("w.sbai");
    expect(rankCandidates(LIST, "", "hospital")[0].matricule).toBe("s.moutaouakil");
    expect(rankCandidates(LIST, "", "shelter")[0].matricule).toBe("h.elidrissi");
    expect(rankCandidates(LIST, "", "unit", 2)).toHaveLength(2);
  });

  it("à profil égal, le nom qui commence par ce qu'on tape passe devant", () => {
    const l = [c("x.1", "Rachid Amrani", ["pct_chef"]), c("x.2", "Amina Rachidi", ["pct_chef"])];
    expect(rankCandidates(l, "amin", "unit").map((x) => x.matricule)).toEqual(["x.2"]);
    expect(rankCandidates(l, "rach", "unit").map((x) => x.matricule)).toEqual(["x.1", "x.2"]);
  });

  it("écrit le grade devant le nom, sauf s'il y est déjà", () => {
    expect(leadText({ nom: "Omar Lahlou", grade: "Colonel" })).toBe("Colonel Omar Lahlou");
    expect(leadText({ nom: "Col. S. Bennani", grade: "Colonel" })).toBe("Col. S. Bennani");
    expect(leadText({ nom: "Colonel Omar Lahlou", grade: "Colonel" })).toBe("Colonel Omar Lahlou");
    expect(leadText({ nom: "Amine Benali" })).toBe("Amine Benali");
    expect(leadText(null)).toBe("");
    expect(leadInitials("Col. S. Bennani")).toBe("SB");
    expect(leadInitials("Hajar El Idrissi")).toBe("HI");
  });

  it("dit ce qu'un compte tient déjà, hors de la fiche qu'on modifie", () => {
    const lead = { matricule: "N.Fassi", nom: "Nadia Fassi", at: "2026-12-17T08:00:00Z" };
    const sources = {
      unit: [{ id: "U3", nom: "3e Bataillon", lead }, { id: "U4", nom: "4e Bataillon" }],
      shelter: [{ id: "AB-02", nom: "École Asni", lead }],
    };
    expect(ledBy("n.fassi", sources).map((x) => `${x.kind}:${x.id}`)).toEqual(["unit:U3", "shelter:AB-02"]);
    expect(ledBy("n.fassi", sources, { kind: "unit", id: "U3" }).map((x) => x.id)).toEqual(["AB-02"]);
    expect(ledBy("personne", sources)).toEqual([]);
  });

  it("n'envoie la désignation que si elle change ; retirer s'écrit \"\"", () => {
    expect(leadPatch(null, null)).toBeUndefined();
    expect(leadPatch({ matricule: "n.fassi" }, { matricule: "N.FASSI" })).toBeUndefined();
    expect(leadPatch(null, { matricule: "n.fassi" })).toBe("n.fassi");
    expect(leadPatch({ matricule: "n.fassi" }, null)).toBe("");
  });
});
