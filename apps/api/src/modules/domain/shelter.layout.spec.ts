import { ConflictException } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import { layoutTypology, readLayout, type ShelterLayoutInput, type ShelterPart } from "@/modules/domain/shelter.layout";

// ============================================================================
// Le plan composé d'un abri (ADR 0054) : ce que le serveur refuse, et ce que
// la fiche en déduit.
// ============================================================================

const part = (p: Partial<ShelterPart> & Pick<ShelterPart, "id" | "type">): ShelterPart => ({ x: 0, z: 0, rot: 0, ...p });
const site = (...parts: ShelterPart[]): ShelterLayoutInput => ({ w: 80, d: 60, gateX: 0, parts });

describe("un plan composé", () => {
  it("dit le type et la capacité de l'abri", () => {
    const tents = part({ id: "a", type: "tents", count: 10, perTent: 6, rows: 2 });
    const school = part({ id: "b", type: "wing", rooms: 5, levels: 1, beds: 80 });
    expect(layoutTypology([tents])).toEqual({ kind: "tentes", capacity: 60, hardCapacity: 0, tents: 10, perTent: 6 });
    expect(layoutTypology([school])).toEqual({ kind: "dur", capacity: 80, hardCapacity: 80, tents: 0, building: "ecole" });
    expect(layoutTypology([tents, school])).toMatchObject({ kind: "hybride", capacity: 140, hardCapacity: 80, tents: 10, perTent: 6 });
    // Deux tailles de tente : pas de « personnes par tente » à annoncer.
    const mixed = layoutTypology([tents, part({ id: "c", type: "tents", count: 2, perTent: 20 })]);
    expect(mixed).toMatchObject({ kind: "tentes", capacity: 100, tents: 12 });
    expect(mixed).not.toHaveProperty("perTent");
    expect(layoutTypology([part({ id: "d", type: "toilets", count: 4 })])).toBeNull();
  });

  it("garde les seuls réglages d'un composant, arrondis et complétés", () => {
    const r = readLayout(site(part({ id: "a", type: "tents", x: 1.234, rot: -90, beds: 9 }), part({ id: "b", type: "road", w: 12.34 })));
    expect(r.ok && r.value.parts).toEqual([
      { id: "a", type: "tents", x: 1.2, z: 0, rot: 270, count: 16, perTent: 6, rows: 2 },
      { id: "b", type: "road", x: 0, z: 0, rot: 0, w: 12.3, d: 4 },
    ]);
  });

  it("refuse ce qui ne tient pas, et dit pourquoi", () => {
    const tents = part({ id: "a", type: "tents" });
    const why = (i: ShelterLayoutInput) => {
      const r = readLayout(i);
      return r.ok ? "" : r.reason;
    };
    expect(why({ ...site(tents), w: 5 })).toMatch(/terrain/);
    expect(why({ ...site(tents), gateX: 40 })).toMatch(/portail/);
    expect(why(site(tents, tents))).toMatch(/deux fois/);
    expect(why(site({ ...tents, x: 41 }))).toMatch(/hors du terrain/);
    expect(why(site({ ...tents, rot: 10 }))).toMatch(/15 degrés/);
    expect(why(site({ ...tents, count: 61 }))).toMatch(/hors limites/);
    expect(why(site(tents, part({ id: "w", type: "water", tanks: 0, taps: 0 })))).toMatch(/point d'eau/);
    expect(why(site(tents, part({ id: "w", type: "water", tankM3: 7 })))).toMatch(/réservoir/);
    expect(why(site(part({ id: "m", type: "mast" })))).toMatch(/aucune place/);
    expect(why(site(...Array.from({ length: 21 }, (_, i) => ({ ...tents, id: `t${i}`, count: 60 }))))).toMatch(/1200 tentes/);
  });
});

describe("un abri et son plan composé", () => {
  const camp = (count: number, perTent = 6) => part({ id: "t", type: "tents", count, perTent, rows: 2 });
  const school = part({ id: "s", type: "wing", rooms: 5, levels: 1, beds: 80 });

  it("fait suivre le type et la capacité, puis les verrouille tant que le plan est là", () => {
    const d = new DomainService();
    const { id } = d.createShelter({ nom: "École d'essai", ville: "Asni", kind: "dur", building: "college", capacity: 200, occupants: 90 });
    const saved = d.saveShelterLayout(id, site(school, camp(10)), "Cdt. Essai");
    expect(saved).toMatchObject({ kind: "hybride", building: "college", hardCapacity: 80, tents: 10, perTent: 6, capacity: 140, occupants: 90, layout: { by: "Cdt. Essai" } });
    expect(() => d.updateShelter(id, { tents: 4 })).toThrow(ConflictException);
    expect(() => d.updateShelter(id, { kind: "dur" })).toThrow(/plan composé/);
    // Le reste de la fiche se modifie comme avant.
    expect(d.updateShelter(id, { staff: 7, building: "lycee" })).toMatchObject({ staff: 7, building: "lycee", capacity: 140 });
  });

  it("ne met personne dehors et n'écrase pas le travail d'un autre", () => {
    const d = new DomainService();
    const { id } = d.createShelter({ nom: "Camp d'essai", ville: "Asni", kind: "tentes", tents: 20, perTent: 5, occupants: 70 });
    expect(() => d.saveShelterLayout(id, site(camp(10)), "A")).toThrow(/70 personnes sont hébergées/);
    const first = d.saveShelterLayout(id, site(camp(12)), "A", "");
    expect(() => d.saveShelterLayout(id, site(camp(15)), "B", "")).toThrow(/changé entre-temps par A/);
    expect(d.saveShelterLayout(id, site(camp(15)), "B", first?.layout?.at)).toMatchObject({ tents: 15, capacity: 90 });
  });

  it("retiré, laisse le type et assez de places pour les présents", () => {
    const d = new DomainService();
    const { id } = d.createShelter({ nom: "Site d'essai", ville: "Asni", kind: "dur", capacity: 1, layout: site(camp(3, 5), { ...camp(1, 20), id: "g" }), by: "A" });
    expect(d.findShelter(id)).toMatchObject({ kind: "tentes", tents: 4, capacity: 35 });
    d.updateShelter(id, { occupants: 35 });
    const back = d.removeShelterLayout(id);
    expect(back?.layout).toBeUndefined();
    expect(back).toMatchObject({ tents: 4, perTent: 9, capacity: 36, occupants: 35 });
  });

  it("une école qui reçoit des tentes devient hybride sans rien perdre", () => {
    const d = new DomainService();
    const { id } = d.createShelter({ nom: "École d'essai", ville: "Asni", kind: "dur", building: "ecole", capacity: 200 });
    expect(d.updateShelter(id, { kind: "hybride", tents: 10, perTent: 6 })).toMatchObject({ kind: "hybride", building: "ecole", hardCapacity: 200, tents: 10, capacity: 260 });
    expect(d.updateShelter(id, { tents: 5 })).toMatchObject({ capacity: 230 });
    const alone = d.updateShelter(id, { kind: "dur" });
    expect(alone).toMatchObject({ kind: "dur", capacity: 200 });
    expect(alone).not.toHaveProperty("tents");
    expect(alone).not.toHaveProperty("hardCapacity");
  });
});
