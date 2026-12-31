import { describe, expect, it } from "vitest";
import { capsForNeed, recommend, type Need } from "@/lib/reco";
import type { Unit } from "@/lib/types";

const unit = (id: string, capabilities?: Unit["capabilities"]): Unit => ({
  id, nom: id, ville: "Casablanca", cmdt: "—", eff: 100, dispo: "ready", readiness: 80, x: 0, y: 0, ll: [-7.6, 33.6], ...(capabilities ? { capabilities } : {}),
});
const chimique: Need = { label: "INC-1", type: "nrbc", target: [-7.5, 33.5] };

describe("recommandation : capacités déclarées sur l'unité", () => {
  it("retient une unité NRBC quel que soit son identifiant", () => {
    const r = recommend(chimique, [unit("U42", ["nrbc", "medical"])]);
    expect(r[0]).toMatchObject({ excluded: false, matchedCaps: ["nrbc", "medical"], exclusion: undefined });
  });

  it("dit quelle capacité manque, ou que rien n'est déclaré", () => {
    const r = recommend(chimique, [unit("U2", ["genie"]), unit("U43")]);
    expect(Object.fromEntries(r.map((s) => [s.unit.id, s.exclusion]))).toEqual({ U2: "nrbc", U43: "undeclared" });
  });
});

describe("recommandation : ce que le besoin réclame", () => {
  const seisme = (kind: "logistics" | "evac" | "unit"): Need => ({ label: "REQ-1", type: "earthquake", target: [-7.5, 33.5], caps: capsForNeed(kind, "earthquake") });
  const pool = [unit("SAUVETAGE", ["sar", "medical"]), unit("LOGISTIQUE", ["logistique", "eau"])];

  it("des groupes électrogènes demandent une unité logistique, même sur un séisme ; un besoin d'unités garde le profil de l'incident", () => {
    expect(recommend(seisme("logistics"), pool)[0].unit.id).toBe("LOGISTIQUE");
    expect(recommend(seisme("unit"), pool)[0].unit.id).toBe("SAUVETAGE");
    expect(recommend(seisme("evac"), pool)[0].unit.id).toBe("SAUVETAGE");
  });

  it("une unité toute proche qui ne sait rien faire de ce qui est demandé passe après une unité lointaine qui sait", () => {
    const loin = { ...unit("LOIN", ["genie"]), ll: [-5, 35] as [number, number], dispo: "deployed" as const, readiness: 40 };
    expect(recommend(seisme("unit"), [unit("PROCHE", ["logistique"]), loin]).map((s) => s.unit.id)).toEqual(["LOIN", "PROCHE"]);
  });

  it("évacuer sous contamination garde la capacité dure ; ravitailler, non", () => {
    expect(capsForNeed("evac", "nrbc")).toContain("nrbc");
    expect(capsForNeed("logistics", "nrbc")).not.toContain("nrbc");
  });
});
