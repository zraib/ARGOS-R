import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/roles";
import { assignableSides, groupByAssigner, isRequested, maintainsSide, mayAssignUnit, mayShareMeans, sideOfHospital, sideOfMorgue, sideOfRole, sideOfShelter, sideOfUnit } from "@/lib/sides";

// ============================================================================
// Militaire ou civil : les règles du serveur, redites par le poste. La même
// table est tenue par `apps/api/src/shared/sides.spec.ts`.
// ============================================================================

describe("le côté d'un moyen", () => {
  it.each([
    ["far", "military"],
    ["gr", "military"],
    [undefined, "military"],
    ["pc", "civil"],
    ["dgsn", "civil"],
    ["fa", "civil"],
  ] as const)("une unité du corps %s est %s", (corps, side) => expect(sideOfUnit({ corps })).toBe(side));

  it("une unité inconnue est tenue pour militaire", () => expect(sideOfUnit(undefined)).toBe("military"));

  it.each([
    ["mil", "military"],
    ["mil_field", "military"],
    ["civ", "civil"],
    ["civ_univ", "civil"],
    ["civ_field", "civil"],
    [undefined, "civil"],
  ] as const)("un hôpital de nature %s est %s", (kind, side) => expect(sideOfHospital({ kind })).toBe(side));

  it("un abri est civil tant que sa fiche ne dit pas le contraire", () => {
    expect(sideOfShelter({})).toBe("civil");
    expect(sideOfShelter({ side: "military" })).toBe("military");
  });

  it("une morgue suit sa fiche, sinon son hôpital, sinon sa nature", () => {
    const hospitals = [{ id: "H1", kind: "mil" }, { id: "H9", kind: "civ" }];
    expect(sideOfMorgue({ hospitalId: "H1", side: "civil" }, hospitals)).toBe("civil");
    expect(sideOfMorgue({ hospitalId: "H1" }, hospitals)).toBe("military");
    expect(sideOfMorgue({ hospitalId: "H9", kind: "mobile" }, hospitals)).toBe("civil");
    expect(sideOfMorgue({ kind: "mobile" }, hospitals)).toBe("military");
    expect(sideOfMorgue({ kind: "fixed" }, hospitals)).toBe("civil");
  });

  it("seule la Gendarmerie Royale reçoit une demande au lieu d'un ordre", () => {
    expect(["far", "gr", "pc", "dgsn", "fa"].filter((corps) => isRequested({ corps }))).toEqual(["gr"]);
  });
});

describe("qui affecte quel côté", () => {
  it("l'administration les deux, un collaborateur civil les civils, les autres les militaires", () => {
    const by = (side: string) => ROLES.filter((r) => assignableSides(r).join() === side);
    expect(by("military,civil")).toEqual(["superadmin", "admin"]);
    expect(by("civil")).toEqual(["interieur", "wali", "pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"]);
    expect(sideOfRole("wali")).toBe("civil");
    expect(sideOfRole("far_chef")).toBe("military");
  });

  it("un compte civil ne partage pas un moyen militaire, même s'il affecte ses propres unités", () => {
    expect(mayShareMeans("pco_operations", true)).toBe(false);
    expect(mayShareMeans("far_chef", true)).toBe(true);
    expect(mayShareMeans("far_planification", false)).toBe(false);
  });
});

describe("qui affecte cette unité (ADR 0044)", () => {
  const far = { corps: "far", region: "Casablanca-Settat" };
  const pc = { corps: "pc", region: "Casablanca-Settat" };
  it("le droit, puis le côté de l'unité", () => {
    expect(mayAssignUnit({ role: "coia", holds: true }, far)).toBe(true);
    expect(mayAssignUnit({ role: "coia", holds: true }, pc)).toBe(false);
    expect(mayAssignUnit({ role: "pco_operations", holds: true }, pc)).toBe(true);
    expect(mayAssignUnit({ role: "far_logistique", holds: false }, far)).toBe(false);
  });
  it("la Place d'Armes, dans sa région seulement", () => {
    expect(mayAssignUnit({ role: "place_arme", holds: true, region: "Casablanca-Settat" }, far)).toBe(true);
    expect(mayAssignUnit({ role: "place_arme", holds: true, region: "Marrakech-Safi" }, far)).toBe(false);
  });
});

describe("qui tient cette fiche (ADR 0044)", () => {
  it("chaque côté les siennes, l'Administration les deux, un responsable celle que sa portée désigne", () => {
    expect(maintainsSide("far_logistique", "military")).toBe(true);
    expect(maintainsSide("far_logistique", "civil")).toBe(false);
    expect(maintainsSide("pco_logistique", "civil")).toBe(true);
    expect(maintainsSide("pco_logistique", "military")).toBe(false);
    expect(maintainsSide("admin", "civil")).toBe(true);
    expect(maintainsSide("resp_hospital", "civil")).toBe(true);
  });
});

describe("les unités classées, selon qui les affecte", () => {
  // Du meilleur score au moins bon.
  const ranked = [
    { unit: { id: "PC", corps: "pc", region: "Marrakech-Safi" } },
    { unit: { id: "RABAT", corps: "far", region: "Rabat-Salé-Kénitra" } },
    { unit: { id: "KECH", corps: "far", region: "Marrakech-Safi" } },
  ];
  const vue = (role: (typeof ROLES)[number], holds: boolean, region?: string, serving?: string[]) =>
    groupByAssigner(ranked, { role, holds, assigns: (u) => mayAssignUnit({ role, holds, region }, u) }, new Set(serving)).map((g) => [g.key, g.list.map((r) => r.unit.id)]);

  it("celles que le compte affecte viennent d'abord, même moins bien classées", () => {
    expect(vue("far_chef", true)).toEqual([["mine", ["RABAT", "KECH"]], ["civil", ["PC"]]]);
    expect(vue("pco_operations", true)).toEqual([["mine", ["PC"]], ["military", ["RABAT", "KECH"]]]);
  });

  it("la Place d'Armes a les siennes, puis les militaires des autres régions, puis les civiles", () => {
    expect(vue("place_arme", true, "Marrakech-Safi")).toEqual([["mine", ["KECH"]], ["region", ["RABAT"]], ["civil", ["PC"]]]);
  });

  it("qui n'affecte pas lit d'abord son côté ; l'administration, qui affecte tout, n'a qu'un groupe", () => {
    expect(vue("far_logistique", false)).toEqual([["military", ["RABAT", "KECH"]], ["civil", ["PC"]]]);
    expect(vue("admin", true)).toEqual([["mine", ["PC", "RABAT", "KECH"]]]);
  });

  it("une unité qui sert déjà l'opération n'est pas un renfort : elle ferme la liste", () => {
    expect(vue("coia", true, undefined, ["RABAT"])).toEqual([["mine", ["KECH"]], ["civil", ["PC"]], ["serving", ["RABAT"]]]);
  });
});
