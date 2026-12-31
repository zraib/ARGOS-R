import {
  computeAnalytics,
  outcomeOf,
  responseMeasures,
  WINDOW_DAYS,
  type DomainFacts,
  type OrderFact,
  type TriageFact,
} from "@/modules/analytics/domain/analytics";

// ============================================================================
// Analytique de la station : aucun chiffre inventé.
//
// Les délais se mesurent sur les horodatages des missions et des fiches de
// triage, sur 30 jours ; sans mesure, ils valent `null`. La tendance, le taux
// de clôture et la saturation se comptent sur le registre du domaine.
// ============================================================================

const NOW = new Date(2026, 11, 1, 15, 0); // 1er décembre 2026, 15 h (heure locale)
const ilYa = (jours: number, heure = 10) => new Date(2026, 11, 1 - jours, heure, 0).toISOString();
/** Un instant, `min` minutes après `iso`. */
const plus = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();

const vide: DomainFacts = { incidents: [], units: [], hospitals: [], equipment: [] };
const hopital = (id: string, occ: number, reportedAt?: string) => ({ id, nom: `Hôpital ${id}`, ville: "Rabat", lits: 100, occ, reportedAt });

/** Un ordre : alerte, puis acceptation, départ et arrivée aux minutes données (absentes = non franchies). */
function ordre(alerte: string, steps: { accept?: number; depart?: number; site?: number } = {}): OrderFact {
  const milestones = [
    ...(steps.depart !== undefined ? [{ key: "en_route", at: plus(alerte, steps.depart) }] : []),
    ...(steps.site !== undefined ? [{ key: "on_site", at: plus(alerte, steps.site) }] : []),
  ];
  return { issuedAt: alerte, ...(steps.accept !== undefined ? { acceptedAt: plus(alerte, steps.accept) } : {}), milestones };
}

/** Une fiche : tri, puis les déplacements donnés en minutes après le tri. */
function fiche(tri: string, moves: [number, string][] = [], color = "red", stage?: string): TriageFact {
  return {
    color,
    stage: stage ?? moves.at(-1)?.[1] ?? "site",
    triagedAt: tri,
    history: [{ kind: "tagged", at: tri }, ...moves.map(([min, s]) => ({ kind: "moved", at: plus(tri, min), stage: s }))],
  };
}

describe("délais d'intervention — missions d'engagement", () => {
  it("mesurent chaque étape et l'alerte → sur site, en moyenne au dixième de minute", () => {
    const a = computeAnalytics(
      vide,
      [ordre(ilYa(1), { accept: 2, depart: 5, site: 23 }), ordre(ilYa(2), { accept: 4, depart: 9, site: 30 })],
      [],
      NOW,
    );
    expect(a.kpis.avgResponse).toBe(26.5);
    expect(a.samples.avgResponse).toBe(2);
    expect(a.responseTimes?.map((b) => [b.key, b.value, b.samples])).toEqual([
      ["alert_accept", 3, 2],
      ["accept_depart", 4, 2],
      ["depart_onsite", 19.5, 2],
    ]);
  });

  it("une étape non franchie ne compte pas ; une mission sans acceptation notée garde son alerte → sur site", () => {
    const m = responseMeasures([ordre(ilYa(1), { depart: 3, site: 12 }), ordre(ilYa(1), { accept: 1 })], [], NOW);
    expect(m.alert_onsite).toEqual([12]);
    expect(m.alert_accept).toEqual([1]);
    expect(m.accept_depart).toEqual([]);
    expect(m.depart_onsite).toEqual([9]);
  });

  it(`ne retient que les étapes franchies sur ${WINDOW_DAYS} jours, et jamais un délai négatif ou daté du futur`, () => {
    const m = responseMeasures(
      [
        ordre(ilYa(WINDOW_DAYS + 2), { site: 20 }), // trop ancienne
        { issuedAt: ilYa(1), milestones: [{ key: "on_site", at: ilYa(1, 9) }] }, // arrivée avant l'alerte
        { issuedAt: ilYa(0, 14), milestones: [{ key: "on_site", at: ilYa(0, 16) }] }, // arrivée après « maintenant »
        { issuedAt: "pas une date", milestones: [{ key: "on_site", at: ilYa(1) }] },
        ordre(ilYa(3), { site: 15 }),
      ],
      [],
      NOW,
    );
    expect(m.alert_onsite).toEqual([15]);
  });
});

describe("délais d'évacuation — fiches de triage", () => {
  it("tri → départ en évacuation, puis évacuation → admission", () => {
    const a = computeAnalytics(vide, [], [fiche(ilYa(1), [[10, "evacuating"], [55, "hospital"]]), fiche(ilYa(1), [[20, "evacuating"], [45, "hospital"]])], NOW);
    expect(a.kpis.evacAdmit).toBe(35);
    expect(a.samples.evacAdmit).toBe(2);
    expect(a.responseTimes?.map((b) => [b.key, b.value])).toEqual([
      ["triage_evac", 15],
      ["evac_admit", 35],
    ]);
  });

  it("une évacuation annulée puis reprise : l'admission se mesure depuis le dernier départ", () => {
    const m = responseMeasures([], [fiche(ilYa(1), [[10, "evacuating"], [30, "site"], [60, "evacuating"], [90, "hospital"]])], NOW);
    expect(m.triage_evac).toEqual([10]);
    expect(m.evac_admit).toEqual([30]);
  });

  it("sans aucune mesure, les délais valent null et le graphique n'a pas de barre", () => {
    const a = computeAnalytics(vide, [ordre(ilYa(1))], [fiche(ilYa(1))], NOW);
    expect(a.kpis).toMatchObject({ avgResponse: null, evacAdmit: null });
    expect(a.samples).toEqual({ avgResponse: 0, evacAdmit: 0, units: 0 });
    expect(a.responseTimes).toBeNull();
  });
});

describe("issues du triage", () => {
  it("toutes les fiches, la catégorie noire d'abord comptée comme décès", () => {
    expect(outcomeOf(fiche(ilYa(0), [], "black"))).toBe("deceased");
    expect(outcomeOf(fiche(ilYa(0)))).toBe("on_site");
    const a = computeAnalytics(
      vide,
      [],
      [
        fiche(ilYa(40), [[10, "evacuating"], [50, "hospital"]]), // hors fenêtre des délais, mais comptée ici
        fiche(ilYa(0), [[5, "released"]], "green"),
        fiche(ilYa(0), [[5, "evacuating"]]),
        fiche(ilYa(0)),
        fiche(ilYa(0), [], "black"),
        fiche(ilYa(0), [], "yellow"),
      ],
      NOW,
    );
    expect(a.triageOutcomes?.map((b) => [b.key, b.value])).toEqual([
      ["hospital", 1],
      ["released", 1],
      ["evacuating", 1],
      ["on_site", 2],
      ["deceased", 1],
    ]);
  });

  it("sans fiche, pas de graphique", () => {
    expect(computeAnalytics(vide, [], [], NOW).triageOutcomes).toBeNull();
  });
});

describe("registre du domaine — seulement ce qui a une source", () => {
  it("sans rien, le taux de clôture et la part des unités déployées valent null, la tendance est plate", () => {
    const a = computeAnalytics(vide, [], [], NOW);
    expect(a.kpis).toEqual({ avgResponse: null, evacAdmit: null, closedRate: null, unitsDeployed: null });
    expect(a.windowDays).toBe(WINDOW_DAYS);
    expect(a.resourceUtil).toEqual([]);
    expect(a.hospitalSat).toEqual([]);
    expect(a.incidentTrend.map((b) => b.value)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("tendance 7 jours, taux de clôture et saturation sont comptés sur le registre", () => {
    const a = computeAnalytics(
      {
        incidents: [{ createdAt: ilYa(0), st: "open" }, { createdAt: ilYa(6), st: "closed" }, { st: "open" }, { st: "closed" }],
        units: [{ dispo: "deployed" }, { dispo: "ready" }],
        hospitals: [hopital("H1", 80, ilYa(0)), hopital("H2", 0), hopital("H3", 20, ilYa(1))],
        equipment: [],
      },
      [],
      [],
      NOW,
    );
    expect(a.kpis.closedRate).toBe(50);
    expect([a.kpis.unitsDeployed, a.samples.units]).toEqual([50, 2]);
    expect(a.incidentTrend.map((b) => b.label)).toEqual(["J-6", "J-5", "J-4", "J-3", "J-2", "J-1", "Auj."]);
    expect(a.incidentTrend.map((b) => b.value)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    // Seuls les établissements qui ont déclaré.
    expect(a.hospitalSat.map((b) => [b.label, b.value])).toEqual([
      ["[H1] Hôpital H1 · Rabat", 80],
      ["[H3] Hôpital H3 · Rabat", 20],
    ]);
    expect(a.resourceUtil).toEqual([
      expect.objectContaining({ label: "Unités", value: 50 }),
      expect.objectContaining({ label: "Hôpitaux", value: 50 }),
    ]);
  });
});
