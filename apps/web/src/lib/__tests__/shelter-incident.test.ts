import { describe, expect, it } from "vitest";
import { distKmExact, proposeNear } from "@/lib/geo";
import { SHELTER_NEAR, SHELTER_RINGS_KM, incidentChoices, incidentPatch, shelterOperation, shelterOperationText } from "@/lib/shelter-incident";
import { shelterChange } from "@/components/entites/EditShelterModal";
import type { City } from "@/lib/types";
import type { Shelter } from "@/lib/data/modules";

const city = (v: string, ll: [number, number]): City => ({ v, province: "Al Haouz", region: "Marrakech-Safi", ll }) as City;
const LABELS = { none: "Hors opération", elsewhere: "Une autre opération" };
const QUAKE = { id: "INC-2616", titre: "Séisme M5.9 — province d'Al Haouz", ll: [-8.0, 31.0] };

describe("abri rattaché à un incident (ADR 0036) : ce que la fiche dit", () => {
  it("l'incident connu du poste se nomme et mène à son tableau de bord", () => {
    const op = shelterOperation({ incidentId: "INC-2616" }, [QUAKE]);
    expect(op).toEqual({ kind: "incident", id: "INC-2616", titre: QUAKE.titre, href: "/operations/incidents/INC-2616" });
    expect(shelterOperationText(op, LABELS)).toBe("INC-2616 · Séisme M5.9 — province d'Al Haouz");
  });

  it("un incident hors de la liste du poste se lit par son identifiant, sans lien", () => {
    const op = shelterOperation({ incidentId: "INC-2620" }, [QUAKE]);
    expect(op).toEqual({ kind: "incident", id: "INC-2620" });
    expect(shelterOperationText(op, LABELS)).toBe("INC-2620");
  });

  it("un incident tu par le serveur, ou aucun", () => {
    expect(shelterOperationText(shelterOperation({ incidentElsewhere: true }, [QUAKE]), LABELS)).toBe("Une autre opération");
    expect(shelterOperationText(shelterOperation({}, [QUAKE]), LABELS)).toBe("Hors opération");
  });

  it("la liste propose les opérations en cours, et garde celle de l'abri même archivée", () => {
    const list = [QUAKE, { id: "INC-2500", titre: "Ancienne crue", archived: true }];
    expect(incidentChoices(list).map((i) => i.id)).toEqual(["INC-2616"]);
    expect(incidentChoices(list, "INC-2500").map((i) => i.id)).toEqual(["INC-2616", "INC-2500"]);
  });

  it("seul un changement de rattachement est envoyé ; vide détache", () => {
    expect(incidentPatch(undefined, "")).toBeUndefined();
    expect(incidentPatch("INC-2616", "INC-2616")).toBeUndefined();
    expect(incidentPatch(undefined, "INC-2616")).toBe("INC-2616");
    expect(incidentPatch("INC-2616", "")).toBe("");
  });
});

describe("abri près de son incident : la localité voisine, hors de la zone touchée", () => {
  const center = QUAKE.ll as [number, number];

  it("passe la localité frappée (moins de 3 km) et prend la voisine telle quelle", () => {
    const frappee = city("Talat N'Yaaqoub", [-8.0, 31.01]); // ~1 km
    const voisine = city("Ijoukak", [-8.0, 31.07]); // ~8 km
    const r = proposeNear(center, { cities: [frappee, voisine], provinces: [] }, SHELTER_NEAR);
    expect(r.towards).toBe("Ijoukak");
    expect(r.ll).toEqual(voisine.ll);
    expect(r.km).toBeGreaterThanOrEqual(3);
    expect(r.km).toBeLessThanOrEqual(15);
  });

  it("sans localité à moins de 15 km, un point à 5 km dans sa direction", () => {
    const loin = city("Amizmiz", [-8.0, 31.3]); // ~33 km
    const r = proposeNear(center, { cities: [loin], provinces: [] }, SHELTER_NEAR);
    expect(r.towards).toBe("Amizmiz");
    expect(distKmExact(center, r.ll)).toBeCloseTo(5, 1);
  });

  it("la carte trace la bande 3–15 km", () => {
    expect(SHELTER_RINGS_KM).toEqual([3, 15]);
  });
});

describe("modifier un abri : le rattachement dans ce qui est envoyé", () => {
  const base = {
    id: "AB-02",
    nom: "École Talat N'Yaaqoub",
    ville: "Talat N'Yaaqoub",
    kind: "dur",
    capacity: 450,
    occupants: 421,
    staff: 15,
    supplies: "critical",
    needItems: [],
    needs: "—",
    adults: 210,
    children: 168,
    elderly: 43,
  } as unknown as Shelter;
  const form = (s: Shelter, incidentId: string) => ({
    capacity: s.capacity,
    occupants: s.occupants,
    staff: s.staff,
    adults: s.adults,
    children: s.children,
    elderly: s.elderly,
    tents: 1,
    perTent: 5,
    supplies: s.supplies,
    needs: "",
    needItems: [],
    incidentId,
    side: "civil" as const,
  });

  it("rattacher, détacher, ne rien changer", () => {
    expect(shelterChange(base, form(base, "INC-2616"))).toEqual({ incidentId: "INC-2616" });
    const lie = { ...base, incidentId: "INC-2616" } as Shelter;
    expect(shelterChange(lie, form(lie, ""))).toEqual({ incidentId: "" });
    expect(shelterChange(lie, form(lie, "INC-2616"))).toBeNull();
  });

  it("un incident tu ne se change pas depuis la fenêtre", () => {
    const tu = { ...base, incidentElsewhere: true } as Shelter;
    expect(shelterChange(tu, form(tu, ""))).toBeNull();
  });
});
