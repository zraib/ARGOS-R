import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/roles";
import { assignableSides, isRequested, mayShareMeans, sideOfHospital, sideOfMorgue, sideOfRole, sideOfShelter, sideOfUnit } from "@/lib/sides";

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
