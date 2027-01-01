import { describe, expect, it } from "vitest";
import { bodyOf, byDay, chainFigures, echelonOf, entryPlan, inFilter, margins, rowsOf, tollRows, type OrsecEntry } from "@/lib/orsec";
import type { Incident } from "@/lib/types";

const inc = (over: Partial<Incident>) => ({ id: "INC-1", titre: "Crue", type: "flood", region: "Souss-Massa", st: "open", ...over }) as Incident;
const far = { far: { at: "2026-12-15T08:00:00Z", by: "x", byName: "X" } };
const post = { id: "P-1", zone: "", seats: [] };
const command = (c: unknown) => ({ command: c }) as unknown as Partial<Incident>;

describe("tableau ORSEC — qui commande", () => {
  it("compte ce que tient chaque échelon sur les opérations ouvertes", () => {
    const g = chainFigures([
      inc({ id: "A", ...command({ ...far, tactical: [post, post] }) }),
      inc({ id: "B", region: "Fès-Meknès", ...command({ far: { ...far.far, endProposed: { at: "", by: "", byName: "" } }, tactical: [] }) }),
      inc({ id: "C", ...command({ requested: { at: "", by: "", byName: "" }, tactical: [] }) }),
      inc({ id: "D", closure: { proposed: { at: "", by: "", byName: "" } } as Incident["closure"] }),
      // Close ou archivée : plus personne n'y commande.
      inc({ id: "E", st: "closed", ...command({ ...far, tactical: [post] }) }),
      inc({ id: "F", archived: true }),
    ]);
    expect(g).toEqual({ open: 4, awaiting: 1, far: 2, ending: 1, posts: 2, noPost: 1, closures: 1, regions: 2, civil: 2 });
    expect(chainFigures([])).toMatchObject({ open: 0, far: 0, civil: 0 });
  });

  it("une fonction de la plateforme se range à son échelon", () => {
    expect(["coia", "far_chef", "pct_securite", "interieur", "wali", "pco_secretariat", "strategic", "place_arme"].map((r) => echelonOf(r as never))).toEqual(["coia", "far", "pct", "interieur", "wali", "pco", undefined, undefined]);
  });
});

describe("tableau ORSEC — la marge", () => {
  const h = (over: object) => ({ lits: 100, occ: 0, rea: 10, reaOcc: 0, reserved: 0, reportedAt: "2026-12-01T08:00:00Z", ...over });

  it("lit ce qui est pris et ce qui reste, le plus tendu d'abord", () => {
    const m = margins({
      units: [{ dispo: "deployed", eff: 120 }, { dispo: "ready", eff: 80 }, { dispo: "standby", eff: 40 }, { dispo: "ready", eff: 160 }],
      hospitals: [h({ occ: 60, reaOcc: 9, reserved: 5 }), h({ occ: 80, reaOcc: 10 })],
      shelters: [{ capacity: 200, occupants: 50 }, { capacity: 100, occupants: 10 }],
    });
    expect(m.map((x) => [x.key, x.used, x.total, x.left, x.pct])).toEqual([
      ["icu", 19, 20, 1, 95],
      // Cinq lits réservés : ni occupés, ni libres.
      ["beds", 140, 200, 55, 70],
      ["units", 2, 4, 2, 50],
      ["people", 160, 400, 240, 40],
      ["shelters", 60, 300, 240, 20],
    ]);
  });

  it("un hôpital qui n'a rien déclaré n'est pas un hôpital vide ; sans source, pas de ligne", () => {
    expect(margins({ units: [], hospitals: [h({ reportedAt: undefined })], shelters: [] })).toEqual([]);
  });
});

describe("tableau ORSEC — le bilan par opération", () => {
  it("la plus lourde d'abord, chaque personne une fois ; archivées et sans victime n'y sont pas", () => {
    const t = tollRows([
      inc({ id: "A", casualties: { dead: 2, injured: 5, missing: 1 } }),
      // Les « blessés » d'une épidémie sans compteur dédié sont des infectés.
      inc({ id: "B", type: "epidemic", casualties: { dead: 0, injured: 40, missing: 0 } }),
      inc({ id: "C" }),
      inc({ id: "D", casualties: { dead: 9, injured: 9, missing: 9 }, archived: true }),
    ]);
    expect(t.rows.map((r) => [r.id, r.toll.total])).toEqual([["B", 40], ["A", 8]]);
    expect(t.total).toEqual({ dead: 2, injured: 5, infected: 40, contaminated: 0, missing: 1, total: 48 });
  });
});

describe("tableau ORSEC — la main courante", () => {
  const e = (kind: OrsecEntry["kind"], text = "", at = "2026-12-15T10:00:00Z"): OrsecEntry => ({ id: `${kind}-${at}`, kind, at, author: "a", authorName: "A", text });

  it("se lit par jour, dans l'ordre reçu, et se filtre", () => {
    const list = [e("decision", "Évacuer", "2026-12-15T10:00:00Z"), e("plan_action", "x", "2026-12-15T09:00:00Z"), e("activation", "", "2026-12-14T09:00:00Z")];
    expect(byDay(list).map((d) => [d.day, d.entries.length])).toEqual([["2026-12-15", 2], ["2026-12-14", 1]]);
    expect(byDay([])).toEqual([]);
    expect(list.map((x) => [inFilter(x, "all"), inFilter(x, "decision"), inFilter(x, "plan")])).toEqual([[true, true, false], [true, false, true], [true, false, true]]);
  });

  it("nomme le plan et son action, même quand le nom ou l'action portent un deux-points", () => {
    const plans = [{ id: "PL-014", name: "ORSEC : Haut Atlas" }];
    expect(entryPlan(e("plan_activation", "PL-014 · ORSEC : Haut Atlas"), plans)).toEqual({ id: "PL-014", name: "ORSEC : Haut Atlas", action: "" });
    expect(entryPlan(e("plan_action", "PL-014 · ORSEC : Haut Atlas : Publier : numéros d'urgence"), plans)).toEqual({ id: "PL-014", name: "ORSEC : Haut Atlas", action: "Publier : numéros d'urgence" });
    // Plan retiré du registre, ou registre fermé à ce compte.
    expect(entryPlan(e("plan_action", "PL-099 · Plan Canicule : Ouvrir les salles"), [])).toEqual({ id: "PL-099", name: "Plan Canicule", action: "Ouvrir les salles" });
    expect(entryPlan(e("plan_action", "texte libre"), [])).toEqual({ id: null, name: "texte libre", action: "" });
  });
});

describe("tableau ORSEC — la saisie des fonctions", () => {
  it("nettoie, écarte les lignes vides, refuse une ligne à moitié remplie ; l'échelon ne part que pour l'organigramme", () => {
    const rows = [...rowsOf([{ id: "O-1", role: "Chef du PC FAR", name: "Col. B", echelon: "far" }, { id: "O-2", role: "Conseiller", name: "M. Z" }]), { key: "n", role: " ", name: "", echelon: "" as const }];
    expect(bodyOf(rows, true)).toEqual([{ id: "O-1", role: "Chef du PC FAR", name: "Col. B", echelon: "far" }, { id: "O-2", role: "Conseiller", name: "M. Z" }]);
    expect(bodyOf(rows, false)![0]).not.toHaveProperty("echelon");
    expect(bodyOf([{ key: "n", role: "Chef", name: " ", echelon: "" }], true)).toBeNull();
    expect(bodyOf([], true)).toEqual([]);
  });
});
