import { describe, expect, it } from "vitest";
import { recommend, type Need } from "@/lib/reco";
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
