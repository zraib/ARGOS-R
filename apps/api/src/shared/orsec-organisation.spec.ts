import { CELLULES, FONCTIONS, celluleOf, celluleOfFonction, echelonOf, fonctionLabel } from "@/shared/orsec-organisation";
import { LEGACY_ROLE_MAP, ROLES, ROLE_LABELS, permissionsForRole, roleHasPermission, type Role } from "@/shared/permissions";
import { MORGUE_TYPE_OF_ROLE, REGIONAL_ROLES, ROLE_RESPONSIBILITY, ROLE_SCOPE_KEY } from "@/shared/responsibilities";

// ADR 0040 — l'organigramme du dispositif ORSEC, tel qu'il a été transmis.
describe("Organisation ORSEC — cellules, sous-cellules et rôles", () => {
  const roles = (echelon: string) => CELLULES.filter((c) => c.echelon === echelon).map((c) => c.role);

  it("cinq cellules au PC opérationnel, quatre au PC tactique, quatre au PC FAR", () => {
    expect(roles("pco")).toEqual(["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"]);
    expect(roles("pct")).toEqual(["pct_chef", "pct_securite", "pct_operations", "pct_logistique"]);
    expect(roles("far")).toEqual(["far_chef", "far_planification", "far_operations", "far_logistique"]);
  });

  it("vingt-neuf fonctions, chacune dans une seule cellule", () => {
    expect(FONCTIONS).toHaveLength(29);
    expect(new Set(FONCTIONS).size).toBe(29);
    expect(celluleOfFonction("pct_actions_sociales")?.role).toBe("pct_operations");
    expect(fonctionLabel("far_subsistance")).toBe("Subsistance, Hébergement et Ravitaillement");
    expect(fonctionLabel("inconnue")).toBe("");
    expect(fonctionLabel(undefined)).toBe("");
  });

  it("chaque cellule est un rôle nommé par son poste de commandement puis son nom", () => {
    for (const c of CELLULES) {
      expect(ROLES).toContain(c.role);
      expect(ROLE_LABELS[c.role].endsWith(` · ${c.label}`)).toBe(true);
      expect(celluleOf(c.role)).toBe(c);
    }
    expect(echelonOf("wali")).toBe("strategique");
    expect(echelonOf("resp_hospital")).toBeUndefined();
  });

  it("la portée suit l'échelon : la région au PC opérationnel, une opération au PC tactique et au PC FAR", () => {
    for (const c of CELLULES) expect([c.role, ROLE_SCOPE_KEY[c.role]]).toEqual([c.role, c.echelon === "pco" ? "region" : "incident"]);
    expect([...REGIONAL_ROLES].sort()).toEqual(["pco_communication", "pco_logistique", "pco_operations", "pco_secretariat", "pco_technique", "place_arme", "wali"]);
  });

  it("aucun rôle ne garde un nom d'avant, et chaque ancien nom a sa reprise", () => {
    for (const ancien of ["opcom", "tacom", "bluecell", "greencell", "orangecell"]) {
      expect(ROLES as readonly string[]).not.toContain(ancien);
      expect(ROLES).toContain(LEGACY_ROLE_MAP[ancien]);
    }
    const noms = Object.values(ROLE_LABELS).join(" ");
    expect(noms).not.toMatch(/OPCOM|TACOM|bleue|verte|orange/i);
  });

  it("les deux responsables ajoutés ont leur entité : un hôpital de campagne, une morgue mobile", () => {
    expect(ROLE_RESPONSIBILITY.resp_field_hospital).toBe("field_hospital");
    expect(ROLE_RESPONSIBILITY.resp_mobile_morgue).toBe("morgue");
    expect(MORGUE_TYPE_OF_ROLE).toMatchObject({ resp_morgue: "fixed", resp_mobile_morgue: "mobile" });
  });
});

describe("Organisation ORSEC — qui peut quoi", () => {
  const qui = (permission: Parameters<typeof roleHasPermission>[1]): Role[] => ROLES.filter((r) => r !== "superadmin" && roleHasPermission(r, permission));

  it("déclarer un incident : l'administration, la Cellule opérations de la région, le chef de PC tactique", () => {
    expect(qui("incidents:create")).toEqual(["admin", "pco_operations", "pct_chef"]);
    expect(qui("incidents:archive")).toEqual(["admin", "pco_secretariat", "pco_operations"]);
  });

  it("déclencher ou lever ORSEC : le Wali et son Secrétariat Général, personne d'autre", () => {
    expect(qui("orsec:update")).toEqual(["wali", "pco_secretariat"]);
  });

  it("un responsable n'a d'écriture que sur la nature d'entité qu'il tient", () => {
    const tient: Partial<Record<Role, string[]>> = {
      resp_hospital: ["hospinet"], resp_field_hospital: ["hospinet"], resp_shelter: ["shelters"],
      resp_morgue: ["morgue"], resp_mobile_morgue: ["morgue"], resp_unit: ["units"], resp_equipment: ["equipment"],
    };
    for (const [role, modules] of Object.entries(tient)) {
      const ecrits = ["hospinet", "shelters", "morgue", "units", "equipment"].filter((f) => permissionsForRole(role as Role).some((p) => p === `${f}:update`));
      expect([role, ecrits]).toEqual([role, modules]);
    }
  });

  it("nul n'est privé de la carte ni de la messagerie : on ne coordonne pas ce qu'on ne peut pas joindre", () => {
    for (const r of ROLES) {
      expect([r, roleHasPermission(r, "map:view"), roleHasPermission(r, "comms:view")]).toEqual([r, true, true]);
    }
  });
});
