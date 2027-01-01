// ============================================================================
// IRIS — règles du registre des scénarios (domaine pur, ADR 0100)
// ============================================================================

import {
  EMPTY_TOLL,
  MODELS_OF,
  ScenarioStateError,
  ScenarioValidationError,
  SMALL_SPILL_KG,
  createScenario,
  editScenario,
  emptyScenariosState,
  legacyPlume,
  legacyQuake,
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
  model: "allen-2012",
  figures: [{ key: "intensity_max", value: 7.4, unit: "ems" }],
  reached: [{ kind: "province", id: "Al Haouz", name: "Al Haouz", minutes: null, value: 6.2, unit: "ems" }],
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

  it("un séisme reste dans ce que son équation sait dire : magnitude 5 à 7,9, foyer à 5 km ou plus", () => {
    const empty = emptyScenariosState();
    expect(() => createScenario(empty, quake({ params: { magnitude: 4.4, depthKm: 10 } }), actor, at)).toThrow(/magnitude de 5 à 7.9/);
    expect(() => createScenario(empty, quake({ params: { magnitude: 8.4, depthKm: 10 } }), actor, at)).toThrow(/magnitude de 5 à 7.9/);
    expect(() => createScenario(empty, quake({ params: { magnitude: 6, depthKm: 2 } }), actor, at)).toThrow(/profondeur de 5 à 200/);
    expect(one(createScenario(empty, quake({ params: { magnitude: 5, depthKm: 5, night: true } }), actor, at)).params).toEqual({ magnitude: 5, depthKm: 5, night: true });
  });

  it("le résultat d'un séisme porte le modèle d'aujourd'hui, ou celui d'avant pour les fiches qu'il a calculées", () => {
    expect(MODELS_OF.quake).toEqual(["allen-2012", "bakun-wentworth"]);
    const state = createScenario(emptyScenariosState(), quake(), actor, at);
    expect(() => recordResult(state, "SIM-001", { ...result, model: "bakun-wentworth" }, actor, at)).not.toThrow();
    expect(() => recordResult(state, "SIM-001", { ...result, model: "rothermel" }, actor, at)).toThrow(/modèle/);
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
    expect(one(state).result?.model).toBe("allen-2012");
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

describe("Une crue porte ce que sa source exige, et rien d'autre", () => {
  const dam = { label: "Barrage Lalla Takerkoust", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.13, 31.36] as [number, number] };
  const flood = (params: ScenarioInput["params"]): ScenarioInput => quake({ name: "Crue de l'oued N'Fis", hazard: "flood", place: dam, params });
  const all = { flow: 1500, durationH: 6, volumeHm3: 53, damHeightM: 60, horizonH: 12 } as const;

  it("une crue de rivière : sa pointe et sa durée", () => {
    const state = createScenario(emptyScenariosState(), flood({ ...all, source: "river" }), actor, at);
    expect(one(state).params).toEqual({ source: "river", flow: 1500, durationH: 6, horizonH: 12 });
    expect(() => createScenario(emptyScenariosState(), flood({ source: "river", flow: 1500, horizonH: 12 }), actor, at)).toThrow(/durationH.*source de crue/);
  });

  it("un déversement : un volume et le temps qu'il met à partir", () => {
    const state = createScenario(emptyScenariosState(), flood({ ...all, source: "lake" }), actor, at);
    expect(one(state).params).toEqual({ source: "lake", volumeHm3: 53, durationH: 6, horizonH: 12 });
    expect(() => createScenario(emptyScenariosState(), flood({ source: "lake", durationH: 6, horizonH: 12 }), actor, at)).toThrow(/volumeHm3.*source de crue/);
  });

  it("une rupture de barrage : le volume retenu et la hauteur d'eau, dont la brèche tire son débit", () => {
    const state = createScenario(emptyScenariosState(), flood({ ...all, source: "dam" }), actor, at);
    expect(one(state).params).toEqual({ source: "dam", volumeHm3: 53, damHeightM: 60, horizonH: 12 });
    // Une fiche d'avant, qui ne portait qu'un débit, ne se réécrit pas telle quelle.
    expect(() => createScenario(emptyScenariosState(), flood({ source: "dam", flow: 900, horizonH: 12 }), actor, at)).toThrow(/volumeHm3.*source de crue/);
  });

  it("refuse une source inconnue, un volume ou une hauteur hors bornes, une durée jouée absente", () => {
    const empty = emptyScenariosState();
    expect(() => createScenario(empty, flood({ ...all, source: "pluie" as never }), actor, at)).toThrow(/Source de la crue inconnue/);
    expect(() => createScenario(empty, flood({ ...all, source: "dam", volumeHm3: 9000 }), actor, at)).toThrow(/volumeHm3.*hors bornes/);
    expect(() => createScenario(empty, flood({ ...all, source: "dam", damHeightM: 2 }), actor, at)).toThrow(/damHeightM.*hors bornes/);
    expect(() => createScenario(empty, flood({ source: "river", flow: 1500, durationH: 6 }), actor, at)).toThrow(/horizonH/);
  });

  it("son résultat nomme son modèle, et porte des volumes et un débit", () => {
    let state = createScenario(emptyScenariosState(), flood({ ...all, source: "dam" }), actor, at);
    expect(() => recordResult(state, "SIM-001", result, actor, at)).toThrow(/modèle/);
    state = recordResult(
      state,
      "SIM-001",
      {
        model: "inertial",
        figures: [
          { key: "flooded_km2", value: 95.1, unit: "km2" },
          { key: "unsafe_km2", value: 68.1, unit: "km2" },
          { key: "max_depth", value: 19.7, unit: "m" },
          { key: "peak_flow", value: 18_482, unit: "m3s" },
          { key: "volume_in", value: 53, unit: "hm3" },
        ],
        reached: [{ kind: "city", id: "c:Tameslouht", name: "Tameslouht", minutes: 118, value: 1.4, unit: "m" }],
        zones: [],
      },
      actor,
      at,
    );
    expect(one(state).status).toBe("computed");
    expect(one(state).result?.figures.map((f) => f.unit)).toEqual(["km2", "km2", "m", "m3s", "hm3"]);
    // Le modèle d'avant reste accepté : les fiches qu'il a calculées se relisent.
    expect(() => recordResult(state, "SIM-001", { model: "runoff", figures: [], reached: [], zones: [] }, actor, at)).not.toThrow();
  });
});

describe("Un rejet toxique se décrit par ce que ses gabarits lisent", () => {
  const site = { label: "Zone industrielle, Mohammédia", province: "Mohammadia", region: "Casablanca-Settat", ll: [-7.38, 33.69] as [number, number] };
  const plume = (params: ScenarioInput["params"]): ScenarioInput => quake({ name: "Fuite d'ammoniac à Mohammédia", hazard: "plume", place: site, params });

  it("garde l'ampleur, le vent, la nuit et la substance du catalogue", () => {
    const params = { spill: "large", windKmh: 18, windFromDeg: 315, night: true, substanceId: "ammonia", substanceName: "Ammoniac anhydre" } as const;
    expect(one(createScenario(emptyScenariosState(), plume(params), actor, at)).params).toEqual(params);
  });

  it("la substance est facultative : sans elle, le gabarit générique suffit", () => {
    const state = createScenario(emptyScenariosState(), plume({ spill: "small", windKmh: 6, windFromDeg: 0 }), actor, at);
    expect(one(state).params).toEqual({ spill: "small", windKmh: 6, windFromDeg: 0 });
  });

  it("exige l'ampleur et le vent, et refuse ce qui sort de leurs domaines", () => {
    const refused = (params: ScenarioInput["params"]) => () => createScenario(emptyScenariosState(), plume(params), actor, at);
    expect(refused({ windKmh: 18, windFromDeg: 315 })).toThrow(/spill.*manquant/);
    expect(refused({ spill: "large", windFromDeg: 315 })).toThrow(/windKmh.*manquant/);
    expect(refused({ spill: "citerne" as never, windKmh: 18, windFromDeg: 315 })).toThrow("Ampleur du déversement inconnue.");
    expect(refused({ spill: "large", windKmh: 18, windFromDeg: 360 })).toThrow(/windFromDeg.*hors bornes/);
    expect(refused({ spill: "large", windKmh: 240, windFromDeg: 0 })).toThrow(/windKmh.*hors bornes/);
  });

  it("ce qui décrivait l'ancienne hypothèse ne reste pas sur la fiche", () => {
    const state = createScenario(emptyScenariosState(), plume({ spill: "large", windKmh: 18, windFromDeg: 315, quantityKg: 20_000, release: "continuous" } as never), actor, at);
    expect(one(state).params).toEqual({ spill: "large", windKmh: 18, windFromDeg: 315 });
  });

  it("son résultat nomme le référentiel retenu : distances du guide, ou gabarit générique", () => {
    const state = createScenario(emptyScenariosState(), plume({ spill: "large", windKmh: 18, windFromDeg: 315, substanceId: "ammonia" }), actor, at);
    const ring: [number, number][] = [[-7.38, 33.69], [-7.37, 33.69], [-7.37, 33.68], [-7.38, 33.69]];
    const erg: ResultInput = {
      model: "erg",
      figures: [{ key: "isolate_m", value: 305, unit: "m" }, { key: "protect_km", value: 1.61, unit: "km" }],
      reached: [{ kind: "hospital", id: "H9", name: "Hôpital Moulay Abdellah, Mohammédia", minutes: 4, value: 1.2, unit: "km" }],
      zones: [{ key: "danger", ring }, { key: "protection", ring }],
    };
    expect(one(recordResult(state, "SIM-001", erg, actor, at)).result).toMatchObject({ model: "erg", exposed: null });
    expect(one(recordResult(state, "SIM-001", { ...erg, model: "atp45", figures: [{ key: "danger_km", value: 2, unit: "km" }] }, actor, at)).result?.model).toBe("atp45");
    expect(() => recordResult(state, "SIM-001", { ...erg, model: "rothermel" }, actor, at)).toThrow("Ce modèle ne va pas avec cet aléa.");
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

  it("une crue d'avant, qui ne portait qu'une source et un débit, se relit dans les termes d'aujourd'hui", () => {
    const old = (id: string, params: Record<string, unknown>) => ({ id, name: "Crue", hazard: "flood", place, params, toll: EMPTY_TOLL, status: "draft", createdAt: at, updatedAt: at, history: [] });
    const state = restoreScenariosState({
      seq: 5,
      scenarios: [
        // Un lâcher de 900 m³/s tenu douze heures : 38,88 millions de m³ déversés en douze heures.
        old("SIM-002", { source: "dam", flow: 900, horizonH: 12 }),
        old("SIM-003", { source: "lake", flow: 50, horizonH: 6 }),
        // Une rivière en crue : cette pointe, sur la durée jouée.
        old("SIM-004", { source: "river", flow: 650, horizonH: 10 }),
        // Une fiche d'aujourd'hui ne bouge pas.
        old("SIM-005", { source: "dam", volumeHm3: 53, damHeightM: 60, horizonH: 12 }),
        old("SIM-006", { source: "pluie", flow: 650, horizonH: 10 }),
      ],
    });
    expect(state.scenarios.map((s) => [s.id, s.params])).toEqual([
      ["SIM-002", { source: "lake", volumeHm3: 38.88, durationH: 12, horizonH: 12 }],
      ["SIM-003", { source: "lake", volumeHm3: 1.08, durationH: 6, horizonH: 6 }],
      ["SIM-004", { source: "river", flow: 650, durationH: 10, horizonH: 10 }],
      ["SIM-005", { source: "dam", volumeHm3: 53, damHeightM: 60, horizonH: 12 }],
    ]);
    // Relue, la fiche se réécrit et se calcule comme une autre.
    const body = { model: "inertial", figures: [{ key: "flooded_km2", value: 12, unit: "km2" }], reached: [], zones: [] } as const;
    expect(() => recordResult(state, "SIM-002", body, actor, at)).not.toThrow();
    expect(() => editScenario(state, "SIM-002", { name: "Crue de projet", hazard: "flood", place, params: state.scenarios[0].params, toll: EMPTY_TOLL }, actor, at)).not.toThrow();
  });

  it("un rejet d'avant, décrit par une masse et un mode, se relit par l'ampleur que les gabarits lisent", () => {
    const kept = (params: Record<string, unknown>) =>
      restoreScenariosState({ seq: 1, scenarios: [{ id: scenarioId(1), name: "Rejet ancien", hazard: "plume", place, params, toll: EMPTY_TOLL, status: "draft", createdAt: at, updatedAt: at, history: [] }] }).scenarios[0]?.params;
    // Le guide sépare petit et grand déversement à 208 litres, un fût : 200 kg tient la même ligne.
    expect(kept({ substanceName: "Ammoniac", quantityKg: 20_000, release: "continuous", windKmh: 18, windFromDeg: 315 })).toEqual({ substanceName: "Ammoniac", spill: "large", windKmh: 18, windFromDeg: 315 });
    expect(kept({ quantityKg: SMALL_SPILL_KG, release: "instant", windKmh: 5, windFromDeg: 90 })).toEqual({ spill: "small", windKmh: 5, windFromDeg: 90 });
    expect(kept({ quantityKg: SMALL_SPILL_KG + 1, release: "instant", windKmh: 5, windFromDeg: 90 })).toEqual({ spill: "large", windKmh: 5, windFromDeg: 90 });
    // Une fiche d'aujourd'hui ne bouge pas, et une fiche sans vent reste illisible.
    expect(legacyPlume({ spill: "small", windKmh: 5, windFromDeg: 90 })).toEqual({ spill: "small", windKmh: 5, windFromDeg: 90 });
    expect(kept({ quantityKg: 500, release: "instant" })).toBeUndefined();
  });

  it("un séisme écrit avant ses bornes d'aujourd'hui se relit ramené à la plus proche, au lieu de disparaître", () => {
    const kept = (params: Record<string, unknown>) =>
      restoreScenariosState({ seq: 1, scenarios: [{ id: scenarioId(1), name: "Séisme ancien", hazard: "quake", place, params, toll: EMPTY_TOLL, status: "draft", createdAt: at, updatedAt: at, history: [] }] }).scenarios[0]?.params;
    expect(kept({ magnitude: 4.2, depthKm: 2, night: true })).toEqual({ magnitude: 5, depthKm: 5, night: true });
    expect(kept({ magnitude: 8.6, depthKm: 30 })).toEqual({ magnitude: 7.9, depthKm: 30 });
    expect(kept({ magnitude: 6.8, depthKm: 18.5 })).toEqual({ magnitude: 6.8, depthKm: 18.5 });
    expect(legacyQuake({ magnitude: 6.8, depthKm: 18.5 })).toEqual({ magnitude: 6.8, depthKm: 18.5 });
    // Une fiche sans profondeur n'est pas complétée : elle reste illisible, comme avant.
    expect(kept({ magnitude: 6 })).toBeUndefined();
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
