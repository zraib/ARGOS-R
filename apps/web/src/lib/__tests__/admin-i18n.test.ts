import { describe, expect, it } from "vitest";
import { ADMIN_FR } from "@/lib/i18n/areas/admin.fr";
import { ADMIN_EN } from "@/lib/i18n/areas/admin.en";
import { ADMIN_AR } from "@/lib/i18n/areas/admin.ar";
import { INCIDENT_ICON_CHOICES } from "@/lib/icons";

// ============================================================================
// Aire « admin » — règles d'écriture que le typage ne voit pas.
//
// Le type garantit que les trois langues ont les mêmes clés ; il ne dit rien
// des variables d'un gabarit, d'une espace sécable devant un deux-points, ni
// d'un pictogramme resté sans nom. Ces règles se vérifient ici, sur les
// chaînes elles-mêmes.
// ============================================================================

/** Toutes les chaînes d'un dictionnaire, à plat : « st_icons.flood » → texte. */
function chaines(o: unknown, prefixe = ""): [string, string][] {
  if (typeof o === "string") return [[prefixe, o]];
  if (typeof o !== "object" || o === null) return [];
  return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => chaines(v, prefixe ? `${prefixe}.${k}` : k));
}

/** Les variables d'un gabarit (« {n} sur {total} » → n, total), triées. */
const variables = (s: string) => [...s.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]).sort();

const FR = chaines(ADMIN_FR);
const EN = new Map(chaines(ADMIN_EN));
const AR = new Map(chaines(ADMIN_AR));

describe("aire admin — gabarits", () => {
  it("chaque gabarit porte les mêmes variables dans les trois langues", () => {
    for (const [cle, fr] of FR) {
      expect(variables(EN.get(cle) ?? ""), `en · ${cle}`).toEqual(variables(fr));
      expect(variables(AR.get(cle) ?? ""), `ar · ${cle}`).toEqual(variables(fr));
    }
  });

  it("aucun pluriel entre parenthèses : un compte s'écrit libellé d'abord", () => {
    for (const d of [ADMIN_FR, ADMIN_EN, ADMIN_AR]) {
      for (const [cle, texte] of chaines(d)) expect(texte, cle).not.toMatch(/\((s|es|ies)\)/i);
    }
  });

  it("un nombre ne précède jamais directement le nom qu'il compte", () => {
    // « {n} comptes » est faux pour n = 1 (et en arabe pour 3 à 10) ; seules
    // les unités de mesure suivent leur nombre.
    const unite = /^\{[a-z]+\}[  ](Go|GB|min|km|s|غيغابايت|د|كم|ث)$/u;
    for (const d of [ADMIN_FR, ADMIN_EN, ADMIN_AR]) {
      for (const [cle, texte] of chaines(d)) {
        if (/^\{n\}[  ]/u.test(texte) && !/^\{n\} (sur|of|من) \{total\}$/u.test(texte)) expect(texte, cle).toMatch(unite);
      }
    }
  });
});

describe("aire admin — typographie française", () => {
  it("espace insécable devant la ponctuation double et autour des guillemets", () => {
    for (const [cle, texte] of FR) {
      expect(texte, cle).not.toMatch(/ [:;?!%»]/);
      expect(texte, cle).not.toMatch(/« /);
    }
  });

  it("espace insécable entre un nombre et son unité", () => {
    for (const [cle, texte] of FR) expect(texte, cle).not.toMatch(/\} (Go|min|km|s|h|m)(?![a-zà-ÿ])/);
  });
});

describe("aire admin — vocabulaire", () => {
  it("un module arrêté est « désactivé », jamais « coupé »", () => {
    for (const [cle, texte] of FR) expect(texte, cle).not.toMatch(/coup[ée]/i);
  });

  it("en arabe, un module est un « مكوّن » : « وحدة » désigne une unité de terrain", () => {
    for (const cle of ["ov_modules_off", "ov_modules_all_on", "mx_legend_on", "mx_legend_off", "mx_open_n", "mx_locked_note", "st_nav_flags"]) {
      expect(AR.get(cle), cle).toMatch(/المكوّن/);
      expect(AR.get(cle), cle).not.toMatch(/الوحد/);
    }
  });

  it("en arabe, le mot de passe est « كلمة السر », comme dans le reste de l'interface", () => {
    for (const [cle, texte] of AR) expect(texte, cle).not.toMatch(/كلمة المرور/);
  });

  it("le journal d'audit est fait d'« entrées » en français, d'« entries » en anglais", () => {
    for (const [cle, texte] of FR) if (cle.includes("audit")) expect(texte, cle).not.toMatch(/écriture/i);
    // Le nom seul : « is recorded » (le verbe) reste juste.
    for (const [cle, texte] of EN) if (cle.includes("audit")) expect(texte, cle).not.toMatch(/\brecords?\b/i);
  });
});

describe("aire admin — pictogrammes des types d'incident", () => {
  const cles = INCIDENT_ICON_CHOICES.map((c) => c.key).sort();

  it.each([
    ["fr", ADMIN_FR],
    ["en", ADMIN_EN],
    ["ar", ADMIN_AR],
  ] as const)("chaque pictogramme proposé a un nom (%s), et aucun nom n'est orphelin", (_langue, d) => {
    expect(Object.keys(d.st_icons).sort()).toEqual(cles);
  });

  it("les noms arabes sont écrits en arabe", () => {
    for (const [cle, nom] of Object.entries(ADMIN_AR.st_icons)) expect(nom, cle).toMatch(/[؀-ۿ]/);
  });
});
