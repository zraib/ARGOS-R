import { sumTolls, tollOf, tollText } from "@/shared/casualties";
import { DomainService } from "@/modules/domain/domain.service";
import { aggregateCasualties } from "@/modules/assistant/copilot/sources";

// ============================================================================
// Bilan humain : une personne n'est comptée qu'une fois
//
// La situation nationale additionnait « blessés » et « contaminés » alors que
// les deux compteurs parlaient des mêmes personnes : 88 victimes affichées pour
// un foyer de 45.
// ============================================================================

describe("bilan humain — une seule règle de lecture", () => {
  it("les « blessés » d'une épidémie sans compteur dédié sont des infectés, comptés une fois", () => {
    expect(tollOf("epidemic", { dead: 2, injured: 43, missing: 0 }))
      .toEqual({ dead: 2, injured: 0, infected: 43, contaminated: 0, missing: 0, total: 45 });
  });

  it("ceux d'un incident chimique ou industriel sont des contaminés", () => {
    expect(tollOf("nrbc", { dead: 0, injured: 23, missing: 2 })).toMatchObject({ injured: 0, contaminated: 23, total: 25 });
    expect(tollOf("industrial", { dead: 3, injured: 41, missing: 1 })).toMatchObject({ injured: 0, contaminated: 41, total: 45 });
  });

  it("un séisme garde ses blessés", () => {
    expect(tollOf("earthquake", { dead: 34, injured: 187, missing: 12 })).toMatchObject({ injured: 187, infected: 0, contaminated: 0, total: 233 });
  });

  it("un compteur dédié, même à zéro, laisse les blessés être des blessés", () => {
    expect(tollOf("nrbc", { dead: 0, injured: 4, missing: 0, contaminated: 9 })).toMatchObject({ injured: 4, contaminated: 9, total: 13 });
    expect(tollOf("epidemic", { dead: 0, injured: 4, missing: 0, infected: 0 })).toMatchObject({ injured: 4, infected: 0, total: 4 });
  });

  it("aucun bilan, ou un compteur négatif, vaut zéro", () => {
    expect(tollOf("flood", undefined).total).toBe(0);
    expect(tollOf("flood", { dead: -3, injured: 1, missing: 0 })).toMatchObject({ dead: 0, total: 1 });
  });

  it("le total consolidé est la somme de ses cinq natures, et celle des lignes par type", () => {
    const d = new DomainService();
    const c = d.stats().casualties;
    expect(c.dead + c.injured + c.infected + c.contaminated + c.missing).toBe(c.total);
    const agg = aggregateCasualties(d.listIncidents(), 99);
    expect(agg.totals).toEqual(c);
    expect(agg.byType.reduce((s, r) => s + r.total, 0)).toBe(c.total);
    expect(sumTolls(d.listIncidents().filter((i) => !i.archived))).toEqual(c);
  });

  it("dit le bilan en toutes lettres, sans nature absente", () => {
    expect(tollText(tollOf("epidemic", { dead: 2, injured: 43, missing: 0 }))).toBe("2 décès, 43 infectés, 0 disparu");
    expect(tollText(tollOf("flood", { dead: 1, injured: 0, missing: 1 }), " · ")).toBe("1 décès · 0 blessé · 1 disparu");
  });
});

describe("corriger un bilan ne fait perdre aucun compteur", () => {
  const declare = (d: DomainService) =>
    d.createIncident({
      type: "nrbc", titre: "Fuite", region: "Marrakech-Safi", sev: "medium", st: "open", x: 1, y: 1, ll: [-7.4, 32.05],
      casualties: { dead: 0, injured: 0, missing: 0, contaminated: 9 },
    });

  it("un écran qui n'envoie que décès, blessés et disparus garde les contaminés", () => {
    const d = new DomainService();
    const inc = declare(d);
    const apres = d.updateIncident(inc.id, { casualties: { dead: 1, injured: 2, missing: 0 } });
    expect(apres?.casualties).toMatchObject({ dead: 1, injured: 2, contaminated: 9 });
  });

  it("un compteur envoyé à zéro est bien remis à zéro", () => {
    const d = new DomainService();
    const inc = declare(d);
    const apres = d.updateIncident(inc.id, { casualties: { dead: 0, injured: 0, missing: 0, contaminated: 0 } });
    expect(apres?.casualties?.contaminated).toBe(0);
  });
});
