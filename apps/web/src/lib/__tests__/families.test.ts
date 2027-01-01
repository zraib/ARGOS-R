import { describe, expect, it } from "vitest";
import { adviceOf, callable, familiesShown, familyCounts, fits, occupantsAfter, placeRequired, soughtName, withLeads, type Household, type HouseholdsView, type RelativeRequest } from "@/lib/families";

const family = (id: string, over: Partial<Household> = {}): Household => ({ id, shelterId: "AB-01", people: 4, needs: [], arrivedAt: "2026-12-30T08:00:00Z", updatedAt: "2026-12-30T08:00:00Z", by: "x", byName: "X", ...over });
const gone: Household["left"] = { at: "2026-12-31T08:00:00Z", to: "home", by: "x", byName: "X" };
const view = (families: Household[], over: Partial<HouseholdsView> = {}): HouseholdsView => ({ shelterId: "AB-01", capacity: 20, occupants: 12, registered: 8, families, announced: [], expected: [], canKeep: true, ...over });

describe("le registre des familles", () => {
  const rows = [family("FA-0001", { head: "Brahim Aït Lahcen", needs: ["infant"] }), family("FA-0002", { head: "Zohra El Idrissi", note: "Insuline" }), family("FA-0003", { head: "Omar Aït Lahcen", left: gone })];

  it("se filtre par présence et par besoin, et se compte pareil", () => {
    expect(familyCounts(view(rows))).toEqual({ here: 2, needs: 1, gone: 1 });
    expect(familiesShown(rows, "here", "").map((h) => h.id)).toEqual(["FA-0001", "FA-0002"]);
    expect(familiesShown(rows, "needs", "").map((h) => h.id)).toEqual(["FA-0001"]);
    expect(familiesShown(rows, "gone", "").map((h) => h.id)).toEqual(["FA-0003"]);
  });

  it("se cherche sans accents ni casse, par nom, numéro ou remarque", () => {
    expect(familiesShown(rows, "here", "ait lahcen").map((h) => h.id)).toEqual(["FA-0001"]);
    expect(familiesShown(rows, "here", "INSULINE").map((h) => h.id)).toEqual(["FA-0002"]);
    expect(familiesShown(rows, "here", "fa-0002").map((h) => h.id)).toEqual(["FA-0002"]);
    expect(familiesShown([family("FA-0009", { namesHidden: true })], "here", "").length).toBe(1);
  });

  it("dit les hébergés après l'arrivée, déjà comptés ou non, et après une correction", () => {
    const v = view([]);
    expect(occupantsAfter(v, 5)).toBe(17);
    expect(occupantsAfter(v, 3, { counted: true })).toBe(12);
    // Huit inscrits et six de plus : la fiche de l'abri en portait trop peu.
    expect(occupantsAfter(v, 6, { counted: true })).toBe(14);
    expect(occupantsAfter(v, 6, { before: 4 })).toBe(14);
    expect(fits(v, 20)).toBe(true);
    expect(fits(v, 21)).toBe(false);
    // Un abri déjà au-delà de sa capacité laisse corriger à la baisse.
    expect(fits({ occupants: 30, capacity: 20 }, 28)).toBe(true);
  });

  it("exige le lieu quand la destination seule ne retrouve pas la famille", () => {
    expect((["home", "relatives", "shelter", "hospital", "other"] as const).filter(placeRequired)).toEqual(["hospital", "other"]);
  });
});

describe("la recherche d'un proche", () => {
  it("n'annonce un décès que si l'identité est signée", () => {
    expect(adviceOf({ state: "dead" })).toBe("unsigned");
    expect(adviceOf({ state: "dead", signed: true })).toBe("signed");
    expect(adviceOf({ state: "missing" })).toBe("missing");
    expect(adviceOf({ state: "sheltered" })).toBe("sheltered");
  });

  it("compte les demandes qui ont une piste à trancher", () => {
    const r = (stage: RelativeRequest["stage"], hits: number) => ({ stage, hits: Array(hits).fill({}) }) as unknown as RelativeRequest;
    expect(withLeads([r("searching", 2), r("searching", 0), r("located", 1), r("closed", 0)])).toBe(1);
  });

  it("écrit le nom, et exige assez de chiffres pour rappeler", () => {
    expect(soughtName({ lastName: "Aït Lahcen", firstName: "Hassan" })).toBe("Hassan Aït Lahcen");
    expect(soughtName({ lastName: "Aït Lahcen" })).toBe("Aït Lahcen");
    expect(callable("06 61 23 45 67")).toBe(true);
    expect(callable("06 61")).toBe(false);
  });
});
