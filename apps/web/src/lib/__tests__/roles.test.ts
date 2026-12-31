import { describe, expect, it } from "vitest";
import { MORGUE_TYPE_OF_ROLE, RESPONSIBILITY_OF_ROLE, ROLES, ROLE_GROUPS, ROLE_ICONS, ROLE_SCOPE_KEY, groupRoles, isRole, isSuperAdmin, roleGroupOf, type Role } from "@/lib/roles";
import { CELLULES, celluleOf, fonctionsOf, isFonction } from "@/lib/organisation";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { EN_MODULES } from "@/lib/i18n/modules.en";
import { AR_MODULES } from "@/lib/i18n/modules.ar";

const tous = ROLES as Role[];

// Les droits ne sont plus recopiés ici : chaque bouton lit la permission que le
// serveur a accordée (`useCan`). Restent à tenir la liste des rôles, son
// rangement et la portée que chacun reçoit.
describe("rôles — l'organisation ORSEC (ADR 0040)", () => {
  it("seul superadmin est super administrateur", () => {
    expect(tous.filter(isSuperAdmin)).toEqual(["superadmin"]);
  });

  it("vingt-cinq rôles uniques, chacun dans un seul groupe et avec son pictogramme", () => {
    expect(tous).toHaveLength(25);
    expect(new Set(tous).size).toBe(25);
    for (const r of tous) {
      expect(ROLE_GROUPS.filter((g) => (g.roles as readonly string[]).includes(r))).toHaveLength(1);
      expect(ROLE_ICONS[r], r).toBeTruthy();
    }
  });

  it("un groupe vide ne s'affiche pas, l'ordre de l'organigramme tient", () => {
    const g = groupRoles(["resp_unit", "pct_chef", "wali"]);
    expect(g.map((x) => [x.key, x.roles])).toEqual([
      ["autorites", ["wali"]],
      ["pct", ["pct_chef"]],
      ["responsables", ["resp_unit"]],
    ]);
    expect(roleGroupOf("far_chef")).toBe("far");
  });

  it("les anciens noms ne sont plus des rôles", () => {
    for (const ancien of ["opcom", "tacom", "bluecell", "greencell", "orangecell", "", null, undefined]) expect(isRole(ancien)).toBe(false);
    expect(isRole("pco_operations")).toBe(true);
  });

  it("portée : une région au PCO, une opération au PCT et au PC FAR, une entité au responsable", () => {
    for (const c of CELLULES) expect(ROLE_SCOPE_KEY[c.role], c.role).toBe(c.echelon === "pco" ? "region" : "incident");
    expect(RESPONSIBILITY_OF_ROLE.resp_field_hospital).toBe("field_hospital");
    expect(RESPONSIBILITY_OF_ROLE.resp_mobile_morgue).toBe("morgue");
    expect(MORGUE_TYPE_OF_ROLE.resp_morgue).toBe("fixed");
    expect(MORGUE_TYPE_OF_ROLE.resp_mobile_morgue).toBe("mobile");
  });

  it("treize cellules, vingt-neuf fonctions, une fonction ne vaut que pour sa cellule", () => {
    expect(CELLULES).toHaveLength(13);
    expect(CELLULES.flatMap((c) => c.fonctions)).toHaveLength(29);
    expect(celluleOf("wali")).toBeUndefined();
    expect(fonctionsOf(["pct_operations"])).toEqual(["pct_secours", "pct_medical", "pct_actions_sociales"]);
    expect(fonctionsOf(["admin", "resp_unit"])).toEqual([]);
    expect(isFonction("pco_medias")).toBe(true);
    expect(isFonction("opcom")).toBe(false);
  });

  it("chaque rôle, groupe, cellule et fonction est nommé dans les trois langues, sans deux rôles homonymes", () => {
    for (const [langue, m] of Object.entries({ fr: FR_MODULES, en: EN_MODULES, ar: AR_MODULES })) {
      const noms = tous.map((r) => m.roles[r]);
      expect(noms.every(Boolean), langue).toBe(true);
      expect(new Set(noms).size, langue).toBe(noms.length);
      for (const g of ROLE_GROUPS) expect(m.organisation.groups[g.key], `${langue} ${g.key}`).toBeTruthy();
      for (const c of CELLULES) {
        expect(m.organisation.cells[c.role], `${langue} ${c.role}`).toBeTruthy();
        for (const f of c.fonctions) expect(m.organisation.fonctions[f], `${langue} ${f}`).toBeTruthy();
      }
    }
  });
});
