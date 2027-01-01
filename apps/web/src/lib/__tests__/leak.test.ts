import { afterEach, describe, expect, it } from "vitest";
import { LEAK_DEFAULTS, downwindDeg, hasErg, inRing, kmBetween, leadOf, paramsOf, perimeters, playedFor, queryOf, reached, resultOf, setupOf, tidy, type LeakRun, type LeakSetup, type PlumeLevel, type PlumeModel } from "@/lib/nrbc/leak";
import type { SpreadPoi } from "@/lib/sim/spread";
import { useArgos } from "@/lib/store";
import type { NrbcPlume } from "@/lib/types";

// Un rejet à l'origine d'un repère simple : 0,01° de longitude à l'équateur
// vaut 1,11 km, ce qui rend les contours lisibles à l'œil.
const POINT: [number, number] = [0, 0];
const square = (half: number, cx = 0, cy = 0): [number, number][] => [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half], [cx - half, cy - half]];

const zone = (model: PlumeModel, level: PlumeLevel, ring: [number, number][], over: Partial<NrbcPlume["fc"]["features"][number]["properties"]> = {}): NrbcPlume["fc"]["features"][number] => ({
  type: "Feature",
  properties: { model, level, kind: level === "danger" ? "circle" : "wedge", radiusKm: null, reachKm: null, lowWind: false, ...over },
  geometry: { type: "Polygon", coordinates: [ring] },
});

const view = (features: NrbcPlume["fc"]["features"]): NrbcPlume => ({
  incidentId: null,
  substance: null,
  spill: "large",
  hour: 0,
  wind: { speedKmh: 18, fromDeg: 270, time: null, isDay: true },
  models: ["atp45", "erg"],
  generatedAt: "2027-01-01T12:00:00.000Z",
  fc: { type: "FeatureCollection", features },
});

/** Ammoniac, grand déversement : l'ERG isole 305 m et protège 1,61 km ; l'ATP-45 pose 2 km et 10 km. */
const BOTH = view([
  zone("atp45", "danger", square(0.018), { radiusKm: 2 }),
  zone("atp45", "protection", square(0.09, 0.09, 0), { reachKm: 10 }),
  zone("erg", "danger", square(0.003), { radiusKm: 0.305 }),
  zone("erg", "protection", square(0.0145, 0.0145, 0), { kind: "square", reachKm: 1.61 }),
]);
const ATP_ONLY = view(BOTH.fc.features.filter((f) => f.properties.model === "atp45"));
/** Sous 10 km/h : danger, vigilance tout autour, et une nappe d'axe qui n'est pas un périmètre. */
const LOW_WIND = view([
  zone("atp45", "danger", square(0.018), { radiusKm: 2 }),
  zone("atp45", "vigilance", square(0.09), { kind: "circle", radiusKm: 10 }),
  zone("atp45", "protection", square(0.09, 0.09, 0), { reachKm: 10, lowWind: true }),
]);

const setup = (over: Partial<LeakSetup> = {}): LeakSetup => ({ ...LEAK_DEFAULTS, windKmh: 18, windFromDeg: 270, substanceId: "ammonia", substanceName: "Ammoniac anhydre", ...over });
const run = (v: NrbcPlume, over: Partial<LeakSetup> = {}): LeakRun => ({ point: POINT, setup: setup(over), view: v });
const poi = (id: string, ll: [number, number], kind: SpreadPoi["kind"] = "hospital"): SpreadPoi => ({ id, kind, nom: `Lieu ${id}`, ll });

describe("Un rejet supposé — l'hypothèse", () => {
  it("ramène des réglages saisis à la main dans leurs bornes, au degré et au kilomètre-heure", () => {
    expect(tidy({ spill: "large", windKmh: 17.6, windFromDeg: 360, night: false, substanceId: "", substanceName: "  Chlore  " })).toEqual({ spill: "large", windKmh: 18, windFromDeg: 0, night: false, substanceId: null, substanceName: "Chlore" });
    expect(tidy(setup({ windKmh: 480, windFromDeg: -90 }))).toMatchObject({ windKmh: 200, windFromDeg: 270 });
    expect(tidy(setup({ windKmh: Number.NaN, windFromDeg: Number.NaN, spill: "citerne" as never }))).toMatchObject({ windKmh: 0, windFromDeg: 0, spill: "large" });
  });

  it("pose au serveur la question de sa route, sans ce qui vaut le défaut", () => {
    expect(queryOf([-7.38, 33.69], setup())).toEqual({ ll: "-7.38,33.69", windKmh: "18", windFromDeg: "270", spill: "large", substanceId: "ammonia" });
    expect(queryOf(POINT, setup({ night: true, substanceId: null }), "atp45")).toEqual({ ll: "0,0", windKmh: "18", windFromDeg: "270", spill: "large", night: "true", models: "atp45" });
  });

  it("le nuage part à l'opposé de la direction d'où vient le vent", () => {
    expect([downwindDeg(0), downwindDeg(270), downwindDeg(315)]).toEqual([180, 90, 135]);
  });
});

describe("Un rejet supposé — le référentiel retenu", () => {
  it("l'ERG quand la substance a ses distances, sauf si l'on demande l'ATP-45", () => {
    expect([hasErg(BOTH), leadOf(BOTH, null), leadOf(BOTH, "erg"), leadOf(BOTH, "atp45")]).toEqual([true, "erg", "erg", "atp45"]);
  });

  it("sans distances du guide, le gabarit générique, quoi qu'on ait demandé", () => {
    expect([hasErg(ATP_ONLY), leadOf(ATP_ONLY, null), leadOf(ATP_ONLY, "erg")]).toEqual([false, "atp45", "atp45"]);
  });

  it("la nappe d'axe tracée par vent faible n'est pas un périmètre", () => {
    expect(perimeters(LOW_WIND, "atp45").map((z) => z.level)).toEqual(["danger", "vigilance"]);
  });
});

describe("Un rejet supposé — les lieux pris dans les zones", () => {
  it("dit si un point est dans un contour, et la distance entre deux points", () => {
    expect([inRing([0, 0], square(0.01)), inRing([0.02, 0], square(0.01)), inRing([0.02, 0], square(0.01, 0.02, 0))]).toEqual([true, false, true]);
    expect(kmBetween([0, 0], [0.01, 0])).toBeCloseTo(1.112, 2);
  });

  it("range les lieux du plus exposé au moins exposé ; pris dans deux zones, un lieu compte dans la plus sévère", () => {
    const places = [poi("loin", [0.15, 0]), poi("sous-le-vent", [0.05, 0]), poi("au-pied", [0.001, 0]), poi("dehors", [-0.5, 0]), poi("proche", [0.03, 0])];
    const got = reached(run(BOTH), "atp45", places);
    expect(got.map((p) => [p.id, p.level])).toEqual([["au-pied", "danger"], ["proche", "protection"], ["sous-le-vent", "protection"], ["loin", "protection"]]);
    // Dans la zone d'isolement, le lieu est tenu pour atteint d'emblée ; ailleurs, le temps que met le vent.
    expect(got[0].minutes).toBe(0);
    expect(got[2]).toMatchObject({ km: 5.6, minutes: 19 });
  });

  it("le référentiel retenu change les lieux : l'ERG de l'ammoniac porte à 1,61 km, pas à 10", () => {
    const places = [poi("a", [0.01, 0]), poi("b", [0.05, 0])];
    expect(reached(run(BOTH), "erg", places).map((p) => p.id)).toEqual(["a"]);
    expect(reached(run(BOTH), "atp45", places).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("par vent faible, aucune heure ne se dit : le nuage peut dériver de tous côtés", () => {
    const got = reached(run(LOW_WIND, { windKmh: 6 }), "atp45", [poi("amont", [-0.05, 0]), poi("axe", [0.05, 0])]);
    expect(got.map((p) => [p.id, p.level, p.minutes])).toEqual([["amont", "vigilance", null], ["axe", "vigilance", null]]);
  });
});

describe("Un rejet supposé — ce que le registre garde", () => {
  const places = [poi("a", [0.01, 0]), poi("u", [0.001, 0], "unit")];

  it("les distances de l'ERG, ses deux périmètres, les lieux un par un, et aucune population", () => {
    const r = resultOf(run(BOTH), "erg", places);
    expect(r.model).toBe("erg");
    expect(r.figures).toEqual([{ key: "isolate_m", value: 305, unit: "m" }, { key: "protect_km", value: 1.61, unit: "km" }]);
    expect(r.zones.map((z) => z.key)).toEqual(["danger", "protection"]);
    expect(r.reached).toEqual([
      { kind: "unit", id: "u", name: "Lieu u", minutes: 0, value: 0.1, unit: "km" },
      { kind: "hospital", id: "a", name: "Lieu a", minutes: 4, value: 1.1, unit: "km" },
    ]);
    expect(r.exposed).toBeNull();
  });

  it("le gabarit générique : 2 km, 10 km, un secteur de 30° de part et d'autre de l'axe", () => {
    expect(resultOf(run(BOTH), "atp45", []).figures).toEqual([{ key: "danger_km", value: 2, unit: "km" }, { key: "hazard_km", value: 10, unit: "km" }, { key: "half_angle", value: 30, unit: "deg" }]);
  });

  it("par vent faible : pas de secteur, donc pas d'angle, et la nappe d'axe ne s'enregistre pas", () => {
    const r = resultOf(run(LOW_WIND, { windKmh: 6 }), "atp45", []);
    expect(r.figures).toEqual([{ key: "danger_km", value: 2, unit: "km" }, { key: "hazard_km", value: 10, unit: "km" }]);
    expect(r.zones.map((z) => z.key)).toEqual(["danger", "vigilance"]);
  });
});

describe("Un rejet supposé — la boucle avec une fiche", () => {
  it("l'hypothèse d'une fiche se joue telle quelle, et se réécrit à l'identique", () => {
    const params = { substanceId: "ammonia", substanceName: "Ammoniac anhydre", spill: "large", windKmh: 18, windFromDeg: 315 } as const;
    const played = setupOf(params, LEAK_DEFAULTS);
    expect(played).toEqual({ spill: "large", windKmh: 18, windFromDeg: 315, night: false, substanceId: "ammonia", substanceName: "Ammoniac anhydre" });
    expect(paramsOf(played)).toEqual(params);
    expect(paramsOf(setupOf({ spill: "small", windKmh: 6, windFromDeg: 0, night: true }, LEAK_DEFAULTS))).toEqual({ spill: "small", windKmh: 6, windFromDeg: 0, night: true });
  });

  it("un résultat n'appartient qu'à la fiche qui porte ce point et cette hypothèse ; le nom lu dans une autre langue ne change rien", () => {
    const r = run(BOTH);
    const sheet = (over: object = {}, ll: [number, number] = [0, 0]) => ({ params: { ...paramsOf(r.setup), ...over }, place: { ll } });
    expect(playedFor(r, sheet())).toBe(true);
    expect(playedFor(r, sheet({ substanceName: "Anhydrous ammonia" }))).toBe(true);
    expect(playedFor(r, sheet({ windFromDeg: 90 }))).toBe(false);
    expect(playedFor(r, sheet({ spill: "small" }))).toBe(false);
    expect(playedFor(r, sheet({ night: true }))).toBe(false);
    expect(playedFor(r, sheet({}, [0.01, 0]))).toBe(false);
  });
});

describe("Un rejet supposé — parti de la fiche d'une substance (ADR 0109)", () => {
  afterEach(() => useArgos.setState(useArgos.getInitialState(), true));

  it("l'hypothèse prend la substance, et la carte attend le point du rejet", () => {
    useArgos.getState().leakFromSubstance("chlorine", "Chlore");
    const st = useArgos.getState();
    expect(st.leakSetup).toMatchObject({ substanceId: "chlorine", substanceName: "Chlore" });
    expect(st.simPicking).toBe("leak");
  });

  it("quitte la fiche qu'on jouait et rend au référentiel retenu son défaut, sans toucher au reste de l'hypothèse", () => {
    useArgos.setState({ leakFor: "SIM-002", leakLead: "atp45", leakSetup: { ...LEAK_DEFAULTS, windKmh: 22, night: true, substanceId: "ammonia", substanceName: "Ammoniac anhydre" } });
    useArgos.getState().leakFromSubstance("chlorine", "Chlore");
    const st = useArgos.getState();
    expect(st.leakFor).toBeNull();
    expect(st.leakLead).toBeNull();
    expect(st.leakSetup).toMatchObject({ windKmh: 22, night: true, substanceId: "chlorine", substanceName: "Chlore" });
  });

  it("un rejet déjà posé garde son point : la carte n'attend rien", () => {
    useArgos.setState({ leakPoint: [-7.39, 33.7] });
    useArgos.getState().leakFromSubstance("chlorine", "Chlore");
    const st = useArgos.getState();
    expect(st.leakPoint).toEqual([-7.39, 33.7]);
    expect(st.simPicking).toBeNull();
  });
});
