import { describe, expect, it } from "vitest";
import { placeName, stationPlaces, type StationRegisters } from "@/lib/sim/places";

// Les lieux qu'un phénomène simulé peut atteindre : chacun avec l'identifiant
// de sa fiche, et un nom que l'on reconnaît loin de la carte.

describe("Lieux de la station", () => {
  it("ajoute la ville au nom qui ne la dit pas", () => {
    expect(placeName("Hôpital Mohammed V", "Taroudant")).toBe("Hôpital Mohammed V, Taroudant");
    expect(placeName("CHU Ibn Rochd — Casablanca", "Casablanca")).toBe("CHU Ibn Rochd — Casablanca");
    expect(placeName("Hôpital de Tetouan", "Tétouan")).toBe("Hôpital de Tetouan");
    expect(placeName("Hôpital Hassan II", " ")).toBe("Hôpital Hassan II");
    expect(placeName("Hôpital Hassan II")).toBe("Hôpital Hassan II");
  });

  it("distingue deux hôpitaux du même nom, et ne garde que ce qui a une position", () => {
    const st = {
      hospitals: [
        { id: "HC091", nom: "Hôpital Mohammed V", ville: "Taroudant", ll: [-8.88, 30.47] },
        { id: "HC084", nom: "Hôpital Mohammed V", ville: "Ouarzazate", ll: [-6.91, 30.92] },
        { id: "HC000", nom: "Hôpital sans position", ville: "Nulle part" },
      ],
      units: [{ id: "U7", nom: "7e Régiment", ville: "Marrakech", ll: [-8, 31.6] }],
      incidents: [],
      engagements: [],
      shelters: [{ id: "A3", nom: "Gymnase municipal", ville: "Safi", ll: [-9.24, 32.3] }],
      cities: [{ v: "Safi", ll: [-9.24, 32.3] }],
    } as unknown as StationRegisters;
    const places = stationPlaces(st);
    expect(places.map((p) => p.id)).toEqual(["h:HC091", "h:HC084", "u:U7", "a:A3", "c:Safi"]);
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
    expect(places.slice(0, 2).map((p) => p.nom)).toEqual(["Hôpital Mohammed V, Taroudant", "Hôpital Mohammed V, Ouarzazate"]);
    expect(places.find((p) => p.id === "a:A3")).toMatchObject({ kind: "shelter", nom: "Gymnase municipal, Safi" });
  });
});
