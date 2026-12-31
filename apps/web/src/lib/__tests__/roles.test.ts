import { describe, expect, it } from "vitest";
import { isCivil, MORGUE_TYPE_OF_ROLE, RESPONSIBILITY_OF_ROLE, ROLES, ROLE_GROUPS, ROLE_ICONS, ROLE_SCOPE_KEY, chargesOf, groupRoles, isRole, isSuperAdmin, roleGroupOf, sharedSecondRole, withSecond, type Role } from "@/lib/roles";
import { CELLULES, attributionsOf, celluleOf } from "@/lib/organisation";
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

  it("vingt-sept rôles uniques, chacun dans un seul groupe et avec son pictogramme", () => {
    expect(tous).toHaveLength(27);
    expect(new Set(tous).size).toBe(27);
    for (const r of tous) {
      expect(ROLE_GROUPS.filter((g) => (g.roles as readonly string[]).includes(r))).toHaveLength(1);
      expect(ROLE_ICONS[r], r).toBeTruthy();
    }
  });

  it("un groupe vide ne s'affiche pas, l'ordre de l'organigramme tient", () => {
    const g = groupRoles(["resp_unit", "wali", "pct_chef", "far_chef", "coia"]);
    expect(g.map((x) => [x.key, x.roles])).toEqual([
      ["commandement", ["coia"]],
      ["far", ["far_chef"]],
      ["pct", ["pct_chef"]],
      ["interieur", ["wali"]],
      ["responsables", ["resp_unit"]],
    ]);
    expect(ROLE_GROUPS.map((x) => x.key)).toEqual(["station", "commandement", "far", "pct", "interieur", "pco", "responsables"]);
    expect(roleGroupOf("far_chef")).toBe("far");
  });

  it("les anciens noms ne sont plus des rôles", () => {
    for (const ancien of ["opcom", "tacom", "bluecell", "greencell", "orangecell", "", null, undefined]) expect(isRole(ancien)).toBe(false);
    expect(isRole("pco_operations")).toBe(true);
  });

  it("portée : une région au PCO, une opération au PC FAR et au PCT, aucune au COIA ni au Ministère de l'Intérieur", () => {
    for (const c of CELLULES) expect(ROLE_SCOPE_KEY[c.role], c.role).toBe(c.echelon === "pco" ? "region" : "incident");
    for (const r of ["coia", "strategic", "interieur"] as const) expect(ROLE_SCOPE_KEY[r], r).toBeUndefined();
    expect(isCivil(["interieur"]) && isCivil(["wali"])).toBe(true);
    expect(isCivil(["coia"])).toBe(false);
    expect(RESPONSIBILITY_OF_ROLE.resp_field_hospital).toBe("field_hospital");
    expect(RESPONSIBILITY_OF_ROLE.resp_mobile_morgue).toBe("morgue");
    expect(MORGUE_TYPE_OF_ROLE.resp_morgue).toBe("fixed");
    expect(MORGUE_TYPE_OF_ROLE.resp_mobile_morgue).toBe("mobile");
  });

  it("treize cellules, vingt-neuf sous-cellules qui en sont les attributions", () => {
    expect(CELLULES).toHaveLength(13);
    expect(CELLULES.flatMap((c) => c.attributions)).toHaveLength(29);
    expect(celluleOf("wali")).toBeUndefined();
    expect(attributionsOf(FR_MODULES, "pct_operations")).toBe("Secours et sauvetage, Médical, Actions sociales");
    expect(attributionsOf(FR_MODULES, "pct_chef")).toBe("");
    expect(attributionsOf(FR_MODULES, "admin")).toBe("");
  });

  it("chaque rôle, groupe, cellule et attribution est nommé dans les trois langues, sans deux rôles homonymes", () => {
    for (const [langue, m] of Object.entries({ fr: FR_MODULES, en: EN_MODULES, ar: AR_MODULES })) {
      const noms = tous.map((r) => m.roles[r]);
      expect(noms.every(Boolean), langue).toBe(true);
      expect(new Set(noms).size, langue).toBe(noms.length);
      for (const g of ROLE_GROUPS) expect(m.organisation.groups[g.key], `${langue} ${g.key}`).toBeTruthy();
      for (const c of CELLULES) {
        expect(m.organisation.cells[c.role], `${langue} ${c.role}`).toBeTruthy();
        for (const f of c.attributions) expect(m.organisation.attributions[f], `${langue} ${f}`).toBeTruthy();
      }
    }
  });
});

describe("deux entités pour un même compte (ADR 0058)", () => {
  it("chaque forme saisie se relit telle qu'elle a été donnée", () => {
    const cas = [
      // Un hôpital et son hôpital de campagne : une clé par nature.
      { roles: ["resp_hospital"], first: { hospital: "H4" }, second: { role: "resp_field_hospital", id: "FH-2" } },
      // Deux abris : le même rôle, la seconde à part.
      { roles: ["resp_shelter"], first: { shelter: "AB-01" }, second: { role: "resp_shelter", id: "AB-02" } },
      // Une morgue et une morgue mobile : deux rôles, une seule nature.
      { roles: ["resp_morgue"], first: { morgue: "M3" }, second: { role: "resp_mobile_morgue", id: "MM1" } },
      { roles: ["resp_mobile_morgue"], first: { morgue: "MM1" }, second: { role: "resp_morgue", id: "M3" } },
    ] as { roles: Role[]; first: Record<string, string>; second: { role: Role; id: string } }[];
    for (const c of cas) {
      const out = withSecond(c.roles, c.first, c.second);
      expect(new Set(out.roles)).toEqual(new Set([...c.roles, c.second.role]));
      expect(chargesOf(out.roles, out.assignments).map(({ role, id }) => ({ role, id }))).toEqual([{ role: c.roles[0], id: Object.values(c.first)[0] }, c.second]);
    }
  });

  it("deux rôles d'une même nature demandent chacun leur entité, la morgue mobile en second", () => {
    expect(sharedSecondRole(["resp_mobile_morgue", "resp_morgue"])).toBe("resp_mobile_morgue");
    expect(sharedSecondRole(["resp_morgue", "far_chef"])).toBeNull();
    expect(sharedSecondRole(["resp_hospital", "resp_field_hospital"])).toBeNull();
  });
});
