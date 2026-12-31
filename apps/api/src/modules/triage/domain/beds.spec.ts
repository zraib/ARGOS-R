// ============================================================================
// IRIS — vers quel établissement évacuer (domaine pur, ADR 0048)
// ============================================================================

import { distanceKm, rankBeds, type BedSite } from "@/modules/triage/domain/beds";

const POINT: [number, number] = [-8.25, 31.22];
const site = (id: string, patch: Partial<BedSite> = {}): BedSite => ({
  kind: "hospital",
  id,
  nom: id,
  ville: "",
  military: false,
  ll: [-8.0, 31.6],
  free: 5,
  icuFree: 2,
  specialties: [],
  answers: false,
  ...patch,
});
const ids = (victim: Parameters<typeof rankBeds>[0], sites: BedSite[], parentId?: string) => rankBeds(victim, { ll: POINT, ...(parentId ? { parentId } : {}) }, sites).map((o) => o.id);

describe("Vers quel hôpital", () => {
  it("le plus proche d'abord, et jamais un établissement sans lit libre", () => {
    expect(ids({ color: "yellow" }, [site("loin", { ll: [-7.6, 33.5] }), site("plein", { free: 0, ll: POINT }), site("près")])).toEqual(["près", "loin"]);
  });

  it("un militaire va d'abord à l'hôpital militaire, sauf s'il n'a pas le service demandé (réponse 69)", () => {
    const militaire = (specialties: string[]) => site("militaire", { military: true, ll: [-7.6, 33.5], specialties });
    const civil = site("civil", { specialties: ["orthopedie"] });
    expect(ids({ color: "yellow", military: true, specialty: "orthopedie" }, [civil, militaire(["orthopedie"])])).toEqual(["militaire", "civil"]);
    expect(ids({ color: "yellow", military: true, specialty: "orthopedie" }, [civil, militaire(["medecine"])])).toEqual(["civil", "militaire"]);
    // Pour un civil, le côté ne change rien.
    expect(ids({ color: "yellow", specialty: "orthopedie" }, [civil, militaire(["orthopedie"])])).toEqual(["civil", "militaire"]);
  });

  it("depuis un hôpital de campagne, son établissement de rattachement d'abord (réponse 67)", () => {
    const sites = [site("près"), site("parent", { ll: [-7.6, 33.5] })];
    expect(ids({ color: "yellow" }, sites, "parent")).toEqual(["parent", "près"]);
    expect(rankBeds({ color: "yellow" }, { parentId: "parent" }, sites)[0]).toMatchObject({ id: "parent", attached: true, km: null });
  });

  it("une urgence absolue cherche une réanimation libre", () => {
    const sites = [site("près", { icuFree: 0 }), site("réa", { ll: [-7.6, 33.5], icuFree: 1 })];
    expect(ids({ color: "red" }, sites)).toEqual(["réa", "près"]);
    expect(ids({ color: "yellow" }, sites)).toEqual(["près", "réa"]);
  });

  it("un établissement qui a refusé passe en dernier, avec son motif", () => {
    const refusals = [{ kind: "hospital" as const, id: "près", nom: "près", reason: "Bloc saturé.", at: "", byName: "" }];
    const [premier, dernier] = rankBeds({ color: "yellow", refusals }, { ll: POINT }, [site("près"), site("loin", { ll: [-7.6, 33.5] })]);
    expect([premier.id, dernier.id, dernier.refused]).toEqual(["loin", "près", "Bloc saturé."]);
  });

  it("dit si le service demandé est assuré, absent ou inconnu ; ne propose pas l'endroit où la victime est déjà", () => {
    const sites = [site("a", { specialties: ["chirurgie"] }), site("b", { specialties: ["medecine"] }), site("c")];
    expect(rankBeds({ color: "yellow", specialty: "chirurgie" }, { ll: POINT }, sites).map((o) => [o.id, o.specialty])).toEqual([["a", "yes"], ["c", "unknown"], ["b", "no"]]);
    expect(ids({ color: "yellow", admitted: { kind: "hospital", id: "a", nom: "a" } }, sites)).toEqual(["b", "c"]);
  });

  it("mesure à vol d'oiseau : Marrakech et Casablanca sont à 220 km", () => {
    expect(distanceKm([-7.99, 31.63], [-7.59, 33.57])).toBeCloseTo(219, 0);
  });
});
