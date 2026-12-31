import { permissionsForRole, type Role } from "@/shared/permissions";
import type { AuthUser } from "@/common/types/auth-user";
import { unitAssignmentRefusal, type UnitFacts } from "@/modules/domain/unit-assignment";

const FACTS: UnitFacts = {
  sideOf: (_, id) => ({ MIL: "military", MIL_CASA: "military", CIV: "civil" } as const)[id as "MIL"],
  regionOfEntity: (_, id) => (id === "MIL_CASA" ? "Casablanca-Settat" : "Marrakech-Safi"),
};
const who = (role: Role, region?: string): AuthUser => ({
  sub: role,
  username: role,
  role,
  permissions: role === "superadmin" ? "*" : permissionsForRole(role),
  ...(region ? { scope: { region } } : {}),
});
const may = (role: Role, unit: string, region?: string) => unitAssignmentRefusal(who(role, region), unit, FACTS) === null;

describe("Affecter une unité (réponse 49 du commandement)", () => {
  it("les militaires au commandement et au PC FAR, les civiles à la Cellule opérations du PC opérationnel", () => {
    for (const r of ["coia", "strategic", "far_chef", "far_operations"] as const) expect([r, may(r, "MIL"), may(r, "CIV")]).toEqual([r, true, false]);
    expect([may("pco_operations", "MIL"), may("pco_operations", "CIV")]).toEqual([false, true]);
    for (const r of ["wali", "interieur", "far_logistique", "far_planification", "pct_chef", "pct_operations", "pco_logistique"] as const) {
      expect([r, may(r, "MIL"), may(r, "CIV")]).toEqual([r, false, false]);
    }
    expect([may("superadmin", "MIL"), may("superadmin", "CIV")]).toEqual([true, true]);
  });

  it("la Place d'Armes met à disposition les unités de SA région", () => {
    expect(may("place_arme", "MIL", "Marrakech-Safi")).toBe(true);
    expect(may("place_arme", "MIL_CASA", "Marrakech-Safi")).toBe(false);
    expect(may("place_arme", "MIL")).toBe(false);
  });

  it("une unité inconnue est tenue pour militaire", () => {
    expect(may("pco_operations", "?")).toBe(false);
  });
});
