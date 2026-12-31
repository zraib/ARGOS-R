import { CELLULES, celluleOf, echelonOf, visAVisDe } from "@/shared/orsec-organisation";
import { LEGACY_ROLE_MAP, ROLES, ROLE_LABELS, permissionsForRole, roleHasPermission, type Role } from "@/shared/permissions";
import {
  COLLABORATEURS_CIVILS, FAR_ROLES, MORGUE_TYPE_OF_ROLE, PCT_ROLES, REGIONAL_ROLES, ROLE_RESPONSIBILITY, ROLE_SCOPE_KEY, isCollaborateurCivil, mayDeploy,
} from "@/shared/responsibilities";
import { assignableSides, isRequested, sideOfCorps } from "@/shared/sides";
import { UNIT_CORPS } from "@/shared/unit-corps";

// ADR 0040 — l'organigramme du dispositif ORSEC, tel qu'il a été transmis.
describe("Organisation ORSEC — cellules, sous-cellules et rôles", () => {
  const roles = (echelon: string) => CELLULES.filter((c) => c.echelon === echelon).map((c) => c.role);

  it("cinq cellules au PC opérationnel, quatre au PC tactique, quatre au PC FAR", () => {
    expect(roles("pco")).toEqual(["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"]);
    expect(roles("pct")).toEqual(["pct_chef", "pct_securite", "pct_operations", "pct_logistique"]);
    expect(roles("far")).toEqual(["far_chef", "far_planification", "far_operations", "far_logistique"]);
  });

  it("vingt-neuf sous-cellules : les attributions des cellules, chacune dans une seule", () => {
    const ids = CELLULES.flatMap((c) => c.attributions.map((x) => x.id));
    expect(ids).toHaveLength(29);
    expect(new Set(ids).size).toBe(29);
    expect(celluleOf("pct_operations")?.attributions.map((x) => x.label)).toEqual(["Secours et sauvetage", "Médical", "Actions sociales"]);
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

  it("la portée suit l'échelon : la région au PC opérationnel, une opération au PC FAR et au PC tactique", () => {
    for (const c of CELLULES) expect([c.role, ROLE_SCOPE_KEY[c.role]]).toEqual([c.role, c.echelon === "pco" ? "region" : "incident"]);
    expect([...REGIONAL_ROLES].sort()).toEqual(["pco_communication", "pco_logistique", "pco_operations", "pco_secretariat", "pco_technique", "place_arme", "wali"]);
  });

  it("les cellules se font face, niveau par niveau ; celle de la communication n'a personne en face", () => {
    expect(visAVisDe("pco_operations")).toEqual(["pct_operations", "far_operations", "pct_securite", "far_planification"]);
    expect(visAVisDe("pct_chef")).toEqual(["pco_secretariat", "far_chef", "far_operations"]);
    expect(visAVisDe("far_logistique")).toEqual(["pco_logistique", "pct_logistique"]);
    expect(visAVisDe("pct_securite")).toEqual(["pco_technique", "far_planification", "pco_operations"]);
    expect(visAVisDe("pco_communication")).toEqual([]);
    expect(visAVisDe("resp_unit")).toEqual([]);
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

  it("déclarer un incident : le COIA, l'état-major général, le chef du PC FAR et sa Cellule opérations, le Ministère de l'Intérieur", () => {
    expect(qui("incidents:create")).toEqual(["admin", "coia", "strategic", "far_chef", "far_operations", "interieur"]);
    expect(qui("incidents:archive")).toEqual(["admin", "coia", "strategic", "interieur"]);
  });

  it("affecter une unité : le commandement et le PC FAR les militaires, la Cellule opérations du PC opérationnel les civiles ; le reste, les cellules logistiques aussi", () => {
    const unites = ["coia", "strategic", "place_arme", "far_chef", "far_operations", "pco_operations"];
    for (const p of ["unit_assignments:create", "unit_assignments:update"] as const) expect([p, qui(p)]).toEqual([p, unites]);
    const moyens = ["coia", "strategic", "place_arme", "far_chef", "far_operations", "far_logistique", "pco_operations", "pco_logistique"];
    for (const p of ["assignments:create", "assignments:update"] as const) expect([p, qui(p)]).toEqual([p, moyens]);
    for (const r of ["coia", "strategic", "place_arme", "far_chef", "far_operations", "far_logistique"] as const) expect([r, assignableSides(r)]).toEqual([r, ["military"]]);
    for (const r of ["pco_operations", "pco_logistique"] as const) expect([r, assignableSides(r)]).toEqual([r, ["civil"]]);
  });

  it("Protection civile, Sûreté nationale et Forces auxiliaires relèvent du PC opérationnel ; la Gendarmerie royale reste militaire, on lui adresse une demande", () => {
    expect(UNIT_CORPS.map((c) => [c, sideOfCorps(c)])).toEqual(expect.arrayContaining([["pc", "civil"], ["dgsn", "civil"], ["fa", "civil"], ["far", "military"], ["gr", "military"]]));
    expect(UNIT_CORPS.filter(isRequested)).toEqual(["gr"]);
  });

  it("déclencher ou lever ORSEC : le COIA, l'état-major général, le Ministère de l'Intérieur et le Wali", () => {
    expect(qui("orsec:update")).toEqual(["admin", "coia", "strategic", "interieur", "wali"]);
  });

  it("les civils collaborent : aucun ne lit la synthèse nationale ni la position des moyens militaires, ne met une unité en œuvre, ne tient le registre des unités", () => {
    expect([...COLLABORATEURS_CIVILS].sort()).toEqual(["interieur", "pco_communication", "pco_logistique", "pco_operations", "pco_secretariat", "pco_technique", "wali"]);
    for (const role of COLLABORATEURS_CIVILS) {
      expect(isCollaborateurCivil(role)).toBe(true);
      for (const p of ["dashboard:view", "tracking:view", "units:update", "teams:create", "personnel:create"] as const) {
        expect([role, p, roleHasPermission(role, p)]).toEqual([role, p, false]);
      }
      // Les parcs civils sont tenus par la cellule logistique du PC opérationnel, et par elle seule.
      expect([role, roleHasPermission(role, "equipment:create")]).toEqual([role, role === "pco_logistique"]);
    }
  });

  it("qui désigne qui : le COIA tout le PC FAR et le PC tactique, le chef du PC FAR les PC tactiques, celui-ci ses équipes, aucun civil personne", () => {
    for (const cible of [...FAR_ROLES, ...PCT_ROLES]) expect([cible, mayDeploy("coia", [cible])]).toEqual([cible, true]);
    for (const cible of FAR_ROLES) expect([cible, mayDeploy("far_chef", [cible])]).toEqual([cible, false]);
    for (const cible of PCT_ROLES) expect([cible, mayDeploy("far_chef", [cible])]).toEqual([cible, true]);
    expect(PCT_ROLES.filter((r) => mayDeploy("pct_chef", [r]))).toEqual(["pct_securite", "pct_operations", "pct_logistique"]);
    for (const chef of ["coia", "far_chef", "pct_chef"] as const) expect(mayDeploy(chef, ["resp_shelter"])).toBe(true);
    for (const civil of COLLABORATEURS_CIVILS) expect(ROLES.some((r) => mayDeploy(civil, [r]))).toBe(false);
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

  it("nul n'est privé de la messagerie : on ne coordonne pas ce qu'on ne peut pas joindre ; la carte est à tous, sauf au Responsable Équipement", () => {
    for (const r of ROLES) {
      expect([r, roleHasPermission(r, "map:view"), roleHasPermission(r, "comms:view")]).toEqual([r, r !== "resp_equipment", true]);
    }
  });
});
