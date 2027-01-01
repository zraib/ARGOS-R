import { CITIES_MA } from "@/modules/domain/cities.data";
import { PROVINCES_MA, REGIONS_MA } from "@/modules/domain/provinces.data";

// ============================================================================
// Référentiel géographique — ce qui doit rester vrai
//
// Les trois listes (régions, provinces, villes) se référencent par NOM. Une
// faute de frappe dans une seule entrée casserait la cascade région →
// province → ville sans qu'aucun type ne le voie : c'est ce test qui le voit.
// ============================================================================

describe("référentiel géographique — cohérence des trois niveaux", () => {
  const provinces = new Map(PROVINCES_MA.map((p) => [p.v, p]));

  it("compte les douze régions du découpage de 2015", () => {
    expect(REGIONS_MA).toHaveLength(12);
  });

  it("chaque province appartient à une région du référentiel", () => {
    for (const p of PROVINCES_MA) expect(REGIONS_MA).toContain(p.region);
  });

  it("chaque ville désigne une province EXISTANTE, orthographiée à l'identique", () => {
    const orphelines = CITIES_MA.filter((c) => !provinces.has(c.province)).map((c) => `${c.v} → ${c.province}`);
    expect(orphelines).toEqual([]);
  });

  it("la région d'une ville est celle de sa province — jamais une autre", () => {
    const incoherentes = CITIES_MA.filter((c) => provinces.get(c.province)?.region !== c.region).map((c) => c.v);
    expect(incoherentes).toEqual([]);
  });

  it("aucun nom de ville en double", () => {
    const noms = CITIES_MA.map((c) => c.v);
    expect(new Set(noms).size).toBe(noms.length);
  });

  it("porte la population du RGPH 2024 : chaque commune a ses habitants, et le total est celui du recensement", () => {
    const sans = CITIES_MA.filter((c) => !Number.isInteger(c.pop) || c.pop <= 0).map((c) => c.v);
    expect(sans).toEqual([]);
    expect(CITIES_MA.reduce((n, c) => n + c.pop, 0)).toBe(36_828_330);
    const ville = (v: string) => CITIES_MA.find((c) => c.v === v)?.pop;
    expect(ville("Casablanca")).toBe(3_215_935);
    expect(ville("Marrakech")).toBe(1_002_697);
    // Cinq villes choisies à la main s'écrivent autrement au recensement : Mohammadia, Kelâat Sraghna, Taroudannt, Arfoud, Er-Rissani.
    expect([ville("Mohammedia"), ville("El Kelâa des Sraghna"), ville("Taroudant"), ville("Erfoud"), ville("Rissani")]).toEqual([194_358, 106_418, 83_496, 28_912, 4_353]);
  });

  it("réunit les 1 503 communes du RGPH 2024 — chaque province propose les siennes", () => {
    expect(CITIES_MA).toHaveLength(1503);
    const parProvince = new Map<string, number>();
    for (const c of CITIES_MA) parProvince.set(c.province, (parProvince.get(c.province) ?? 0) + 1);
    // Aucune province vide ; Al Haouz compte ses 40 communes, Taroudant ses 89.
    for (const p of PROVINCES_MA) expect(parProvince.get(p.v) ?? 0).toBeGreaterThan(0);
    expect(parProvince.get("Al Haouz")).toBe(40);
    expect(parProvince.get("Taroudant")).toBe(89);
  });

  it("chaque commune est posée dans le Royaume", () => {
    const horsCadre = CITIES_MA.filter((c) => c.ll[0] < -17.2 || c.ll[0] > -0.9 || c.ll[1] < 20.7 || c.ll[1] > 36).map((c) => c.v);
    expect(horsCadre).toEqual([]);
  });
});


describe("abris sur la carte (ADR 0034)", () => {
  it("un abri sans position prend celle de sa commune, puis du chef-lieu de sa province", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DomainService } = require("@/modules/domain/domain.service") as typeof import("@/modules/domain/domain.service");
    const d = new DomainService();
    const abris = d.listShelters();
    expect(abris.length).toBeGreaterThan(0);
    for (const a of abris) expect(a.ll).toBeDefined();
    const amizmiz = abris.find((a) => a.ville === "Amizmiz");
    if (amizmiz) {
      expect(amizmiz.ll![0]).toBeGreaterThan(-8.6);
      expect(amizmiz.ll![0]).toBeLessThan(-7.9);
    }
    // La position est déduite à la lecture : la ligne tenue n'est pas réécrite.
    expect(d.findShelter(abris[0].id)?.ll).toBeUndefined();
  });
});
