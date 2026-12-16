import {
  ENGAGEMENT_LIMITS,
  EngagementConflictError,
  EngagementValidationError,
  closeEngagements,
  compareEngagements,
  decideRelease,
  emptyEngagementsState,
  hoursSince,
  openEngagements,
  readAssignInput,
  readReleaseInput,
  restoreEngagementsState,
  type ResolvedItem,
} from "@/modules/engagements/domain/engagements";

const actor = { username: "op.benali", name: "Cdt. Benali" };
const incident = { id: "INC-2616", label: "INC-2616 · Séisme Al Haouz" };
const person: ResolvedItem = { kind: "person", id: "PE-1", qty: 1, label: "Adj. Rahmouni", detail: "Sapeur", holderKind: "unit", holderId: "U2", holderName: "3e Bataillon du Génie" };
const stock: ResolvedItem = { kind: "stock", id: "EQ-1", qty: 40, label: "Tentes 6 places", detail: "Hébergement", holderKind: "unit", holderId: "U4", holderName: "2e Groupe Logistique" };

describe("Registre des engagements — saisie", () => {
  it("relit un lot : texte nettoyé, quantité 1 par défaut, une seule fois chaque ressource", () => {
    expect(readAssignInput({ incidentId: " INC-2616 ", mission: "  Recherche   et sauvetage ", items: [{ kind: "person", id: "PE-1", qty: 9 }, { kind: "stock", id: "EQ-1" }] })).toEqual({
      incidentId: "INC-2616",
      mission: "Recherche et sauvetage",
      items: [{ kind: "person", id: "PE-1", qty: 1 }, { kind: "stock", id: "EQ-1", qty: 1 }],
    });
  });

  it("refuse un incident absent, un lot vide, trop long, une nature inconnue, un doublon, une quantité invalide", () => {
    expect(() => readAssignInput({ items: [{ kind: "person", id: "PE-1" }] })).toThrow(EngagementValidationError);
    expect(() => readAssignInput({ incidentId: "INC-1", items: [] })).toThrow(EngagementValidationError);
    expect(() => readAssignInput({ incidentId: "INC-1", items: Array.from({ length: ENGAGEMENT_LIMITS.batch + 1 }, (_, i) => ({ kind: "person", id: `PE-${i}` })) })).toThrow(EngagementValidationError);
    expect(() => readAssignInput({ incidentId: "INC-1", items: [{ kind: "drone", id: "X" }] })).toThrow(EngagementValidationError);
    expect(() => readAssignInput({ incidentId: "INC-1", items: [{ kind: "person", id: "PE-1" }, { kind: "person", id: "PE-1" }] })).toThrow(EngagementValidationError);
    expect(() => readAssignInput({ incidentId: "INC-1", items: [{ kind: "stock", id: "EQ-1", qty: 0 }] })).toThrow(EngagementValidationError);
    expect(() => readAssignInput({ incidentId: "INC-1", mission: "x".repeat(ENGAGEMENT_LIMITS.missionChars + 1), items: [{ kind: "person", id: "PE-1" }] })).toThrow(EngagementValidationError);
    expect(() => readReleaseInput({ items: [] })).toThrow(EngagementValidationError);
    expect(() => readReleaseInput({ items: [{ id: "AF-1", returned: -1 }] })).toThrow(EngagementValidationError);
    expect(readReleaseInput({ items: [{ id: "AF-1", back: "rest" }, { id: "AF-2", returned: 0 }], note: " Relève " })).toEqual({ items: [{ id: "AF-1", back: "rest" }, { id: "AF-2", returned: 0 }], note: "Relève" });
  });
});

describe("Registre des engagements — gestes", () => {
  it("ouvre un engagement par ressource, numéroté, à l'heure et au nom de l'auteur", () => {
    const { state, opened } = openEngagements(emptyEngagementsState(), incident, "Renfort", [person, stock], actor, "2026-12-15T08:00:00.000Z");
    expect(opened.map((e) => e.id)).toEqual(["AF-1", "AF-2"]);
    expect(opened[0]).toMatchObject({ kind: "person", resourceId: "PE-1", qty: 1, status: "open", incidentId: "INC-2616", assignedBy: "op.benali", assignedByName: "Cdt. Benali", releasedAt: null });
    expect(opened[1]).toMatchObject({ kind: "stock", qty: 40, holderName: "2e Groupe Logistique" });
    expect(state.seq).toBe(2);
  });

  it("décide un retour : disponibilité ou repos pour une personne, maintenance pour un véhicule, quantité rentrée pour le matériel", () => {
    const { opened } = openEngagements(emptyEngagementsState(), incident, "", [person, stock, { ...person, kind: "vehicle", id: "VH-1" }], actor, "2026-12-15T08:00:00.000Z");
    const [p, s, v] = opened;
    expect(decideRelease(p, { id: p.id })).toEqual({ back: "available", returned: null });
    expect(decideRelease(p, { id: p.id, back: "rest" })).toEqual({ back: "rest", returned: null });
    expect(() => decideRelease(p, { id: p.id, back: "maintenance" })).toThrow(EngagementValidationError);
    expect(() => decideRelease(p, { id: p.id, returned: 1 })).toThrow(EngagementValidationError);
    expect(decideRelease(v, { id: v.id, back: "maintenance" })).toEqual({ back: "maintenance", returned: null });
    expect(decideRelease(s, { id: s.id })).toEqual({ back: null, returned: 40 });
    expect(decideRelease(s, { id: s.id, returned: 12 })).toEqual({ back: null, returned: 12 });
    expect(() => decideRelease(s, { id: s.id, returned: 41 })).toThrow(EngagementConflictError);
    expect(() => decideRelease(s, { id: s.id, back: "available" })).toThrow(EngagementValidationError);
  });

  it("clôt les engagements décidés, une seule fois", () => {
    const { state, opened } = openEngagements(emptyEngagementsState(), incident, "", [person, stock], actor, "2026-12-15T08:00:00.000Z");
    const closed = closeEngagements(state, new Map([[opened[1].id, { back: null, returned: 30 }]]), "10 tentes laissées sur site", actor, "2026-12-15T20:00:00.000Z");
    expect(closed.engagements[0].status).toBe("open");
    expect(closed.engagements[1]).toMatchObject({ status: "released", returned: 30, releaseNote: "10 tentes laissées sur site", releasedAt: "2026-12-15T20:00:00.000Z" });
    expect(() => decideRelease(closed.engagements[1], { id: "AF-2" })).toThrow(EngagementConflictError);
  });

  it("ordonne : ouverts d'abord (les plus anciens), puis clos (les plus récents) ; compte les heures", () => {
    let s = openEngagements(emptyEngagementsState(), incident, "", [person], actor, "2026-12-15T08:00:00.000Z").state;
    s = openEngagements(s, incident, "", [{ ...person, id: "PE-2" }], actor, "2026-12-15T06:00:00.000Z").state;
    s = openEngagements(s, incident, "", [{ ...person, id: "PE-3" }], actor, "2026-12-15T05:00:00.000Z").state;
    s = closeEngagements(s, new Map([["AF-3", { back: "available", returned: null }]]), "", actor, "2026-12-15T09:00:00.000Z");
    expect([...s.engagements].sort(compareEngagements).map((e) => e.id)).toEqual(["AF-2", "AF-1", "AF-3"]);
    expect(hoursSince("2026-12-15T06:00:00.000Z", new Date("2026-12-15T18:59:00.000Z"))).toBe(12);
    expect(hoursSince("pas une date", new Date())).toBe(0);
  });

  it("relit un état enregistré : illisible et doublons écartés, numéro le plus haut repris", () => {
    const at = "2026-12-15T08:00:00.000Z";
    const state = restoreEngagementsState({
      engagements: [
        { id: "AF-4", kind: "person", resourceId: "PE-1", holderKind: "unit", incidentId: "INC-2616", assignedAt: at, status: "open", seeded: true },
        { id: "AF-4", kind: "person", resourceId: "PE-2", holderKind: "unit", incidentId: "INC-2616", assignedAt: at },
        { id: "AF-5", kind: "drone", resourceId: "X", holderKind: "unit", incidentId: "INC-2616", assignedAt: at },
        { id: "AF-9", kind: "stock", resourceId: "EQ-1", holderKind: "unit", incidentId: "INC-2616", assignedAt: at, status: "released", qty: 3, returned: 2 },
      ],
      seq: 2,
      demoSown: true,
    });
    expect(state.engagements.map((e) => e.id)).toEqual(["AF-4", "AF-9"]);
    expect(state.engagements[0]).toMatchObject({ seeded: true, label: "PE-1", releasedAt: null });
    expect(state.engagements[1]).toMatchObject({ status: "released", releasedAt: at, qty: 3, returned: 2 });
    expect(state).toMatchObject({ seq: 9, demoSown: true });
    expect(restoreEngagementsState(undefined)).toEqual(emptyEngagementsState());
  });
});
