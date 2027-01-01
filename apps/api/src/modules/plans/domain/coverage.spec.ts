import { hazardsInText, regionsInText } from "@/modules/plans/domain/coverage";
import { REGIONS } from "@/shared/regions";

describe("Ce que couvre un plan écrit en texte libre", () => {
  it("lit l'aléa nommé, accents ou non", () => {
    expect(hazardsInText("ORSEC Séisme — Haut Atlas")).toEqual(["quake"]);
    expect(hazardsInText("Plan canicule")).toEqual(["heat"]);
    expect(hazardsInText("Grand froid et neige")).toEqual(["cold"]);
    expect(hazardsInText("Incendies de forêt")).toEqual(["fire"]);
    expect(hazardsInText("Risque chimique, site industriel")).toEqual(["nrbc"]);
  });

  it("une inondation couvre aussi la pluie qui la fait", () => {
    expect(hazardsInText("Plan Inondation — Bassin de l'Ourika")).toEqual(["flood", "rain"]);
  });

  it("ne devine pas : un texte muet, ou un mot voisin, ne couvre rien", () => {
    expect(hazardsInText("Plan de continuité")).toEqual([]);
    expect(hazardsInText("Inventaire des recrues")).toEqual([]);
  });

  it("lit la région nommée, tout le pays pour un plan national, rien sinon", () => {
    expect(regionsInText("Marrakech-Safi", REGIONS)).toEqual(["Marrakech-Safi"]);
    expect(regionsInText("National", REGIONS)).toEqual([]);
    expect(regionsInText("Secteur nord", REGIONS)).toBeNull();
  });
});
