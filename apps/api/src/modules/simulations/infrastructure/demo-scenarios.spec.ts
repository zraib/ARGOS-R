import { SCENARIO_LIMITS, currentModels, restoreScenariosState } from "@/modules/simulations/domain/scenarios";
import { demoScenariosState } from "@/modules/simulations/infrastructure/demo-scenarios";

// Les fiches de démonstration obéissent aux règles du registre : une règle
// qui change sans elles les ferait disparaître à la relecture, ou leur
// laisserait le résultat d'un modèle qui n'est plus celui de leur aléa.

describe("Scénarios de démonstration", () => {
  const demo = demoScenariosState(new Date("2027-01-01T12:00:00Z"));

  it("chaque fiche se relit telle qu'elle a été semée", () => {
    const back = restoreScenariosState(JSON.parse(JSON.stringify(demo)));
    expect(back.scenarios.map((s) => s.id)).toEqual(demo.scenarios.map((s) => s.id));
    for (const s of demo.scenarios) {
      const again = back.scenarios.find((k) => k.id === s.id)!;
      expect(again.params).toEqual(s.params);
      expect(again.result).toEqual(s.result);
    }
  });

  it("chaque résultat nomme le modèle en vigueur de son aléa et tient dans les limites du registre", () => {
    for (const s of demo.scenarios) {
      if (!s.result) continue;
      expect(currentModels(s.hazard)).toContain(s.result.model);
      expect(s.result.figures.length).toBeLessThanOrEqual(SCENARIO_LIMITS.figures);
      expect(s.result.reached.length).toBeLessThanOrEqual(SCENARIO_LIMITS.reached);
      expect(s.result.zones.length).toBeLessThanOrEqual(SCENARIO_LIMITS.zones);
      for (const z of s.result.zones) {
        expect(z.ring.length).toBeLessThanOrEqual(SCENARIO_LIMITS.ringPoints);
        expect(z.ring[z.ring.length - 1]).toEqual(z.ring[0]);
      }
    }
  });

  it("le séisme rejoué est celui de 2023 tel que l'USGS l'a publié, avec le résultat du modèle", () => {
    const quake = demo.scenarios.find((s) => s.id === "SIM-001")!;
    expect(quake.params).toEqual({ magnitude: 6.8, depthKm: 19, night: true });
    expect(quake.place.ll).toEqual([-8.407, 31.073]);
    // La population exposée est celle des communes au recensement de 2024, à trois chiffres significatifs (ADR 0106).
    expect(quake.result?.exposed).toBe(3_040_000);
    expect(quake.result?.figures.find((f) => f.key === "pop_vii")).toEqual({ key: "pop_vii", value: 209_000, unit: "people" });
    expect(quake.result?.figures.find((f) => f.key === "pop_viii_high")?.value).toBe(184_000);
    expect(quake.result?.reached.filter((r) => r.kind === "city").length).toBe(25);
    expect(quake.result?.figures.find((f) => f.key === "intensity_max")?.value).toBe(7.4);
    expect(quake.result?.zones.map((z) => z.key)).toEqual(["intensity_7", "intensity_6", "intensity_5"]);
  });

  it("la fuite d'ammoniac porte l'hypothèse que les gabarits lisent, et le résultat du référentiel retenu", () => {
    const leak = demo.scenarios.find((s) => s.id === "SIM-002")!;
    expect(leak.params).toEqual({ substanceId: "ammonia", substanceName: "Ammoniac anhydre", spill: "large", windKmh: 18, windFromDeg: 315 });
    // ERG 2024, ammoniac anhydre, grand déversement, de jour : isoler 305 m, protéger 1,61 km sous le vent.
    expect(leak.result).toMatchObject({ model: "erg", exposed: null, figures: [{ key: "isolate_m", value: 305, unit: "m" }, { key: "protect_km", value: 1.61, unit: "km" }] });
    expect(leak.result?.zones.map((z) => [z.key, z.ring.length])).toEqual([["danger", 65], ["protection", 5]]);
    // Un gabarit ne compte personne : les lieux sont nommés un par un, jamais dénombrés.
    expect(leak.result?.reached.map((r) => r.id)).toEqual(["h:HC065", "u:U8", "c:Mohammedia"]);
  });
});
