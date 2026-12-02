import { describe, expect, it } from "vitest";
import { ROLES, canArchiveIncident, canDeployPosts, canEditIncident, canManageSubIncidents, canRemoveSubIncident, canReportIncident, isSuperAdmin, type Role } from "@/lib/roles";

// Miroirs côté écran de permissions serveur : on épingle la table de vérité
// pour qu'un élargissement passe par une décision, pas par un oubli.
describe("rôles — tables de vérité", () => {
  const tous = ROLES as Role[];
  it("seul superadmin est super administrateur", () => {
    expect(tous.filter(isSuperAdmin)).toEqual(["superadmin"]);
  });
  // Mêmes rôles que la matrice du serveur (apps/api/src/shared/permissions.ts,
  // lignes `incidents` et `subincidents`) : un bouton montré à un rôle que
  // l'API refuse échoue à chaque clic.
  it("déclarer un incident (incidents:create) : superadmin, admin, opcom", () => {
    expect(tous.filter(canReportIncident).sort()).toEqual(["admin", "opcom", "superadmin"]);
  });
  it("modifier un incident (incidents:update) : superadmin, admin, opcom, tacom", () => {
    expect(tous.filter(canEditIncident).sort()).toEqual(["admin", "opcom", "superadmin", "tacom"]);
  });
  it("archiver un incident (incidents:archive) : superadmin, admin, opcom", () => {
    expect(tous.filter(canArchiveIncident).sort()).toEqual(["admin", "opcom", "superadmin"]);
  });
  it("retirer un sous-incident (subincidents:archive) : superadmin, admin, opcom, tacom", () => {
    expect(tous.filter(canRemoveSubIncident).sort()).toEqual(["admin", "opcom", "superadmin", "tacom"]);
  });
  it("gérer les sous-incidents : superadmin, admin, opcom, tacom, bluecell", () => {
    expect(tous.filter(canManageSubIncidents).sort()).toEqual(["admin", "bluecell", "opcom", "superadmin", "tacom"]);
  });
  it("déployer un poste : superadmin, admin, opcom, tacom", () => {
    expect(tous.filter(canDeployPosts).sort()).toEqual(["admin", "opcom", "superadmin", "tacom"]);
  });
  it("les quinze rôles sont uniques", () => {
    expect(new Set(tous).size).toBe(tous.length);
    expect(tous.length).toBe(15);
  });
});
