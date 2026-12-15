import { describe, expect, it } from "vitest";
import { pickOrDefault, unitFormInitial } from "@/components/responsibility/formState";

describe("état initial du formulaire de gestion d'une unité", () => {
  it("reprend les valeurs enregistrées de l'unité, sans valeur de repli", () => {
    const unit = { cmdt: "Lt-Col. S. Amrani", eff: 290, dispo: "deployed" as const, readiness: 70, capabilities: ["sar" as const] };
    expect(unitFormInitial(unit)).toEqual({ cmdt: "Lt-Col. S. Amrani", eff: 290, dispo: "deployed", readiness: 70, capabilities: ["sar"] });
  });

  it("ne garde que les champs que le formulaire enregistre", () => {
    const unit = { id: "U-01", nom: "1er Bataillon", ville: "Rabat", cmdt: "Cdt A.", eff: 120, dispo: "standby" as const, readiness: 85 };
    expect(Object.keys(unitFormInitial(unit)).sort()).toEqual(["capabilities", "cmdt", "dispo", "eff", "readiness"]);
  });
});

describe("choix d'une liste arrivée après l'ouverture du formulaire", () => {
  it("retient le choix par défaut tant que l'utilisateur n'a rien choisi", () => {
    expect(pickOrDefault("", [], undefined)).toBe("");
    expect(pickOrDefault("", ["M-1", "M-2"], "M-1")).toBe("M-1");
  });

  it("garde le choix de l'utilisateur tant qu'il est proposé", () => {
    expect(pickOrDefault("M-2", ["M-1", "M-2"], "M-1")).toBe("M-2");
    expect(pickOrDefault("M-9", ["M-1", "M-2"], "M-1")).toBe("M-1");
  });
});
