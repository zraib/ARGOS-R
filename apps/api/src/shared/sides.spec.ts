// ============================================================================
// Militaire ou civil : les règles, cas par cas. Le poste redit les mêmes
// (`apps/web/src/lib/__tests__/sides.test.ts`) ; les deux tables se lisent
// côte à côte.
// ============================================================================

import { ROLES } from "@/shared/permissions";
import { assignableSides, isRequested, sideOfCorps, sideOfHospitalKind } from "@/shared/sides";

describe("le côté d'un moyen", () => {
  it.each([
    ["far", "military"],
    ["gr", "military"],
    [undefined, "military"],
    ["pc", "civil"],
    ["dgsn", "civil"],
    ["fa", "civil"],
  ] as const)("une unité du corps %s est %s", (corps, side) => expect(sideOfCorps(corps)).toBe(side));

  it.each([
    ["mil", "military"],
    ["mil_field", "military"],
    ["civ", "civil"],
    ["civ_univ", "civil"],
    ["civ_field", "civil"],
    [undefined, "civil"],
  ] as const)("un hôpital de nature %s est %s", (kind, side) => expect(sideOfHospitalKind(kind)).toBe(side));

  it("seule la Gendarmerie Royale reçoit une demande au lieu d'un ordre", () => {
    expect((["far", "gr", "pc", "dgsn", "fa"] as const).filter(isRequested)).toEqual(["gr"]);
  });
});

describe("qui affecte quel côté", () => {
  it("l'administration les deux, un collaborateur civil les civils, les autres les militaires", () => {
    const by = (side: string) => ROLES.filter((r) => assignableSides(r).join() === side);
    expect(by("military,civil")).toEqual(["superadmin", "admin"]);
    expect(by("civil")).toEqual(["interieur", "wali", "pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"]);
  });
});
