// ============================================================================
// IRIS — règles du registre des scénarios (domaine pur, ADR 0100)
// ============================================================================

import {
  EMPTY_TOLL,
  ScenarioStateError,
  ScenarioValidationError,
  createScenario,
  editScenario,
  emptyScenariosState,
  linkScenario,
  naturalStatus,
  recordResult,
  removeScenario,
  restoreScenariosState,
  scenarioId,
  setScenarioStatus,
  sortScenarios,
  writeLesson,
  type ResultInput,
  type ScenarioInput,
  type ScenariosState,
} from "@/modules/simulations/domain/scenarios";

const actor = { username: "d.rami", name: "Commandant des blindés Driss Rami" };
const at = "2027-01-01T08:00:00.000Z";
const place = { label: "Ighil", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.39, 31.06] as [number, number] };

const quake = (over: Partial<ScenarioInput> = {}): ScenarioInput => ({
  name: "Séisme du Haut Atlas rejoué",
  hazard: "quake",
  place,
  params: { magnitude: 6.8, depthKm: 18 },
  toll: { ...EMPTY_TOLL, injured: 100, urgent: 20, dead: 30, sheltered: 2000, units: 4 },
  ...over,
});

const result: ResultInput = {
  model: "bakun-wentworth",
  figures: [{ key: "intensity_max", value: 8.1, unit: "ems" }],
  reached: [{ kind: "province", id: "Al Haouz", name: "Al Haouz", minutes: null, value: 8.1, unit: "ems" }],
  zones: [],
  exposed: 412_000,
};

const one = (state: ScenariosState) => state.scenarios[0];

describe("Un scénario s'inscrit", () => {
  it("prend un numéro du registre et part en brouillon", () => {
    const state = createScenario(emptyScenariosState(), quake(), actor, at);
    expect(one(state).id).toBe("SIM-001");
    expect(one(state).status).toBe("draft");
    expect(one(state).result).toBeNull();
    expect(one(state).history).toHaveLength(1);
    expect(state.seq).toBe(1);
  });

  it("le numéro suit le registre, jamais le nombre de fiches", () => {
    let state = createScenario(emptyScenariosState(), quake(), actor, at);
    state = createScenario(state, quake({ name: "Deuxième" }), actor, at);
    state = removeScenario(state, "SIM-001");
    state = createScenario(state, quake({ name: "Troisième" }), actor, at);
    expect(state.scenarios.map((s) => s.id)).toEqual(["SIM-002", "SIM-003"]);
  });

  it("refuse un nom trop court, un point absent, une région inconnue", () => {
    const empty = emptyScenariosState();
    expect(() => createScenario(empty, quake({ name: "A" }), actor, at)).toThrow(ScenarioValidationError);
    expect(() => createScenario(empty, quake({ place: { ...place, ll: undefined as never } }), actor, at)).toThrow(ScenarioValidationError);
    expect(() => createScenario(empty, quake({ place: { ...place, region: "Bretagne" } }), actor, at)).toThrow(ScenarioValidationError);
  });

  it("exige les paramètres de son aléa, et écarte ceux d'un autre", () => {
    expect(() => createScenario(emptyScenariosState(), quake({ params: { magnitude: 6.8 } }), actor, at)).toThrow(/depthKm/);
    const state = createScenario(emptyScenariosState(), quake({ params: { magnitude: 6.8, depthKm: 18, fuel: "maquis", windKmh: 40 } }), actor, at);
    expect(one(state).params).toEqual({ magnitude: 6.8, depthKm: 18 });
  });

  it("refuse une magnitude hors bornes", () => {
    expect(() => createScenario(emptyScenariosState(), quake({ params: { magnitude: 12, depthKm: 10 } }), actor, at)).toThrow(/magnitude/);
  });

  it("refuse des urgences absolues plus nombreuses que les blessés", () => {
    expect(() => createScenario(emptyScenariosState(), quake({ toll: { ...EMPTY_TOLL, injured: 10, urgent: 40 } }), actor, at)).toThrow(/comprises/);
  });
});

describe("Un tsunami part d'une faille connue ou d'un séisme libre", () => {
  const coast = { label: "Corniche de Casablanca", province: "Casablanca", region: "Casablanca-Settat", ll: [-7.63, 33.61] as [number, number] };
  const free = { fault: "custom", magnitude: 7.8, mechanism: "reverse", strikeDeg: 60, dipDeg: 35, topKm: 5, srcLng: -9.91314, srcLat: 35.79612, horizonH: 4 } as const;
  const tsunami = (params: ScenarioInput["params"]): ScenarioInput => quake({ name: "Tsunami du golfe de Cadix", hazard: "tsunami", place: coast, params });

  it("une faille connue porte sa géométrie : ce qui décrit un séisme libre ne reste pas sur la fiche", () => {
    const state = createScenario(emptyScenariosState(), tsunami({ ...free, fault: "hsf" }), actor, at);
    expect(one(state).params).toEqual({ fault: "hsf", horizonH: 4 });
  });

  it("un séisme libre se décrit en entier, et son épicentre garde ses décimales", () => {
    const state = createScenario(emptyScenariosState(), tsunami(free), actor, at);
    expect(one(state).params).toEqual({ ...free, srcLng: -9.9131, srcLat: 35.7961 });
    const { mechanism: _mechanism, ...partial } = free;
    expect(() => createScenario(emptyScenariosState(), tsunami(partial), actor, at)).toThrow(/mechanism.*séisme libre/);
  });

  it("refuse une faille inconnue, une magnitude trop faible pour lever une vague, une durée hors du domaine", () => {
    const empty = emptyScenariosState();
    expect(() => createScenario(empty, tsunami({ fault: "san-andreas" as never, horizonH: 4 }), actor, at)).toThrow(/Faille du tsunami inconnue/);
    expect(() => createScenario(empty, tsunami({ ...free, magnitude: 5.2 }), actor, at)).toThrow(/magnitude de 6 à 9/);
    expect(() => createScenario(empty, tsunami({ fault: "hsf", horizonH: 24 }), actor, at)).toThrow(/durée de 1 à 8 heures/);
    expect(() => createScenario(empty, tsunami({ fault: "hsf" }), actor, at)).toThrow(/horizonH/);
  });

  it("son résultat nomme son modèle : hauteurs à la côte et heures d'arrivée par ville", () => {
    let state = createScenario(emptyScenariosState(), tsunami({ fault: "hsf", horizonH: 4 }), actor, at);
    expect(() => recordResult(state, "SIM-001", result, actor, at)).toThrow(/modèle/);
    state = recordResult(
      state,
      "SIM-001",
      {
        model: "okada-swe",
        figures: [
          { key: "first_arrival", value: 42, unit: "min" },
          { key: "max_height", value: 8.9, unit: "m" },
        ],
        reached: [{ kind: "city", id: "casablanca", name: "Casablanca", minutes: 51, value: 7.8, unit: "m" }],
        zones: [],
      },
      actor,
      at,
    );
    expect(one(state).status).toBe("computed");
    expect(one(state).result?.reached[0]).toMatchObject({ minutes: 51, value: 7.8, unit: "m" });
    expect(one(state).result?.exposed).toBeNull();
  });
});

describe("Un feu de forêt se décrit par un combustible normalisé", () => {
  const massif = { label: "Massif de Talassemtane", province: "Chefchaouen", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.15, 35.14] as [number, number] };
  const fire = (params: ScenarioInput["params"]): ScenarioInput => quake({ name: "Feu de forêt de Chefchaouen", hazard: "fire", place: massif, params });
  const dry = { fuel: "maquis", windKmh: 45, windFromDeg: 90, tempC: 38, humidityPct: 18, livePct: 70, horizonH: 8 } as const;

  it("garde le combustible, l'air, et l'eau de la végétation vivante", () => {
    const state = createScenario(emptyScenariosState(), fire(dry), actor, at);
    expect(one(state).params).toEqual(dry);
  });

  it("refuse un combustible hors de la liste, une végétation plus sèche que du bois mort, une durée de plus d'un jour", () => {
    const empty = emptyScenariosState();
    expect(() => createScenario(empty, fire({ ...dry, fuel: "eucalyptus" as never }), actor, at)).toThrow(/Combustible du feu inconnu/);
    expect(() => createScenario(empty, fire({ ...dry, livePct: 10 }), actor, at)).toThrow(/livePct.*hors bornes/);
    expect(() => createScenario(empty, fire({ ...dry, horizonH: 36 }), actor, at)).toThrow(/durée de 1 à 24 heures/);
  });

  it("son résultat nomme le modèle de Rothermel, et une fiche d'avant garde le sien", () => {
    const body: ResultInput = {
      model: "rothermel",
      figures: [
        { key: "burnt_km2", value: 41.2, unit: "km2" },
        { key: "flame_length", value: 6.3, unit: "m" },
      ],
      reached: [{ kind: "city", id: "c:Chefchaouen", name: "Chefchaouen", minutes: 190, value: 4.1, unit: "m" }],
      zones: [{ key: "burnt", ring: [[-5.2, 35.1], [-5.1, 35.1], [-5.1, 35.2], [-5.2, 35.1]], km2: 41.2 }],
    };
    let state = createScenario(emptyScenariosState(), fire(dry), actor, at);
    state = recordResult(state, "SIM-001", body, actor, at);
    expect(one(state).result?.model).toBe("rothermel");
    expect(one(state).result?.zones[0].key).toBe("burnt");
    expect(() => recordResult(state, "SIM-001", { ...body, model: "front" }, actor, at)).not.toThrow();
    expect(() => recordResult(state, "SIM-001", { ...body, model: "runoff" }, actor, at)).toThrow(/modèle/i);
  });
});

describe("Le cycle d'un scénario", () => {
  const start = () => createScenario(emptyScenariosState(), quake(), actor, at);

  it("enregistrer un résultat le rend « calculé »", () => {
    const state = recordResult(start(), "SIM-001", result, actor, at);
    expect(one(state).status).toBe("computed");
    expect(one(state).result?.model).toBe("bakun-wentworth");
    expect(one(state).result?.exposed).toBe(412_000);
  });

  it("refuse un modèle qui ne va pas avec l'aléa", () => {
    expect(() => recordResult(start(), "SIM-001", { ...result, model: "atp45" }, actor, at)).toThrow(/modèle/i);
  });

  it("n'accepte qu'une unité de la liste et une clé en minuscules : l'écran les écrit dans sa langue", () => {
    const with_ = (figure: unknown) => () => recordResult(start(), "SIM-001", { ...result, figures: [figure as ResultInput["figures"][number]] }, actor, at);
    expect(with_({ key: "radius_vii", value: 42, unit: "km" })).not.toThrow();
    expect(with_({ key: "radius_vii", value: 42, unit: "lieues" })).toThrow(/unité/i);
    expect(with_({ key: "Rayon VII", value: 42, unit: "km" })).toThrow(/clé/i);
    expect(() => recordResult(start(), "SIM-001", { ...result, reached: [{ kind: "city", id: "x", name: "X", minutes: 10, value: 2, unit: "coudées" as never }] }, actor, at)).toThrow(/unité/i);
  });

  it("la leçon demande un résultat, puis rend le scénario « exploité »", () => {
    expect(() => writeLesson(start(), "SIM-001", "Trop tard partout.", actor, at)).toThrow(ScenarioStateError);
    const state = writeLesson(recordResult(start(), "SIM-001", result, actor, at), "SIM-001", "Un module héliporté manque à Marrakech.", actor, at);
    expect(one(state).status).toBe("used");
    expect(one(state).lesson?.text).toBe("Un module héliporté manque à Marrakech.");
  });

  it("changer l'hypothèse retire le résultat : des chiffres d'une autre hypothèse mentiraient", () => {
    const computed = recordResult(start(), "SIM-001", result, actor, at);
    const edited = editScenario(computed, "SIM-001", quake({ params: { magnitude: 7.2, depthKm: 18 } }), actor, at);
    expect(edited.scenarios[0].result).toBeNull();
    expect(edited.scenarios[0].status).toBe("draft");
  });

  it("changer le seul nom garde le résultat", () => {
    const computed = recordResult(start(), "SIM-001", result, actor, at);
    const edited = editScenario(computed, "SIM-001", quake({ name: "Séisme d'Ighil, variante de nuit" }), actor, at);
    expect(edited.scenarios[0].result).not.toBeNull();
    expect(edited.scenarios[0].status).toBe("computed");
  });

  it("une modification sans changement est refusée", () => {
    expect(() => editScenario(start(), "SIM-001", quake(), actor, at)).toThrow(/changé/);
  });

  it("archiver puis rouvrir ramène le scénario là où il en était", () => {
    const used = writeLesson(recordResult(start(), "SIM-001", result, actor, at), "SIM-001", "Leçon écrite.", actor, at);
    const archived = setScenarioStatus(used, "SIM-001", "archived", actor, at);
    expect(archived.scenarios[0].status).toBe("archived");
    expect(naturalStatus(archived.scenarios[0])).toBe("used");
    expect(() => setScenarioStatus(archived, "SIM-001", "draft", actor, at)).toThrow(ScenarioStateError);
    const back = setScenarioStatus(archived, "SIM-001", "used", actor, at);
    expect(back.scenarios[0].status).toBe("used");
    expect(back.scenarios[0].before).toBeUndefined();
  });

  it("un scénario archivé ne se modifie pas, ne se calcule pas, ne se conclut pas", () => {
    const archived = setScenarioStatus(start(), "SIM-001", "archived", actor, at);
    expect(() => editScenario(archived, "SIM-001", quake({ name: "Autre nom" }), actor, at)).toThrow(ScenarioStateError);
    expect(() => recordResult(archived, "SIM-001", result, actor, at)).toThrow(ScenarioStateError);
    expect(() => writeLesson(archived, "SIM-001", "Leçon.", actor, at)).toThrow(ScenarioStateError);
  });

  it("relier deux fois le même plan n'écrit qu'une ligne", () => {
    const link = { kind: "plan" as const, id: "PL-014", label: "ORSEC Séisme" };
    const once = linkScenario(start(), "SIM-001", link, actor, at);
    expect(linkScenario(once, "SIM-001", link, actor, at).scenarios[0].links).toHaveLength(1);
  });
});

describe("Le registre se lit dans l'ordre du travail", () => {
  it("les scénarios calculés d'abord, l'archive à la fin", () => {
    const order = sortScenarios([
      { id: "SIM-001", status: "archived", updatedAt: "2027-01-01" } as never,
      { id: "SIM-002", status: "used", updatedAt: "2027-01-01" } as never,
      { id: "SIM-003", status: "computed", updatedAt: "2027-01-01" } as never,
      { id: "SIM-004", status: "draft", updatedAt: "2027-01-01" } as never,
    ]);
    expect(order.map((s) => s.id)).toEqual(["SIM-003", "SIM-004", "SIM-002", "SIM-001"]);
  });
});

describe("L'état enregistré se relit", () => {
  it("garde les fiches lisibles, écarte les autres, et ne réattribue jamais un numéro", () => {
    const state = restoreScenariosState({
      seq: 2,
      scenarios: [
        { id: "SIM-002", name: "Crue", hazard: "flood", place, params: { source: "dam", flow: 900, horizonH: 12 }, toll: EMPTY_TOLL, status: "draft", createdAt: at, updatedAt: at, history: [] },
        { id: "SIM-003", name: "Illisible", hazard: "vent", place, params: {}, toll: EMPTY_TOLL, status: "draft" },
        { nom: "sans identifiant" },
      ],
    });
    expect(state.scenarios.map((s) => s.id)).toEqual(["SIM-002"]);
    expect(state.seq).toBe(2);
  });

  it("un instantané vide rend un registre vide", () => {
    expect(restoreScenariosState(null)).toEqual({ scenarios: [], seq: 0 });
  });

  it("le numéro de séquence suit la plus haute fiche relue", () => {
    const state = restoreScenariosState({
      seq: 1,
      scenarios: [{ id: scenarioId(9), name: "Neuf", hazard: "quake", place, params: { magnitude: 5, depthKm: 10 }, toll: EMPTY_TOLL, status: "draft", createdAt: at, updatedAt: at, history: [] }],
    });
    expect(state.seq).toBe(9);
  });
});
