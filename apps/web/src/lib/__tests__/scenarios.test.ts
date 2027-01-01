import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Registre des scénarios côté poste : lectures pures de l'écran, et la tranche
// du magasin contre un serveur simulé (ADR 0100).
//
// Tenus ici : les chiffres d'en-tête et le filtre ; ce qui a été joué face à
// la vigilance ; ce qui reste à faire ; les manques de l'épreuve des moyens ;
// ce que le formulaire exige avant d'envoyer, et ce qu'il envoie ; pas de
// requête tant que les droits sont inconnus, ni pour un rôle qui ne lit pas le
// registre ; le registre rendu par un geste remplace celui du magasin ; un
// refus dit pourquoi ; un scénario changé ailleurs fait relire.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getScenarios: vi.fn(),
  createScenario: vi.fn(),
  editScenario: vi.fn(),
  recordScenarioResult: vi.fn(),
  writeScenarioLesson: vi.fn(),
  linkScenario: vi.fn(),
  setScenarioStatus: vi.fn(),
  deleteScenario: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createScenariosSlice, type ScenariosSlice } from "@/lib/store/slices/scenarios";
import {
  NO_FILTER,
  bodyOf,
  contentOf,
  countryGaps,
  coverOf,
  draftFor,
  filterScenarios,
  floodParamsFor,
  gapsOf,
  hasToll,
  lastEvent,
  openLessons,
  played,
  summarise,
  toCompute,
  toConclude,
  type Scenario,
  type ScenariosRegisterView,
  type Trial,
  type TrialLine, fieldsOf } from "@/lib/scenarios";
import { draftChecks } from "@/app/simulation/scenarios/_parts/ScenarioFields";
import type { RegionWatch } from "@/lib/anticipation/vigilance";
import type { Permissions } from "@/lib/permissions";

const line = (key: TrialLine["key"], over: Partial<TrialLine> = {}): TrialLine => ({ key, need: 0, region: 0, country: 0, gapRegion: 0, gapCountry: 0, counted: 0, silent: 0, ...over });
const trial = (lines: TrialLine[] = [], unread: Trial["unread"] = []): Trial => ({ lines, unread });

function scenario(over: Partial<Scenario> = {}): Scenario {
  return {
    id: "SIM-001",
    name: "Séisme Haut Atlas rejoué",
    hazard: "quake",
    place: { label: "Épicentre Al Haouz", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.41, 31.06] },
    params: { magnitude: 6.8, depthKm: 18.5 },
    toll: { injured: 1200, urgent: 140, dead: 300, sheltered: 5000, units: 24 },
    note: "",
    status: "computed",
    result: {
      at: "2027-01-01T08:00:00.000Z",
      by: "m.tazi",
      byName: "Lt-Col. A. Tazi",
      model: "allen-2012",
      figures: [{ key: "intensityMax", value: 8.2, unit: "" }],
      reached: [{ kind: "hospital", id: "H-1", name: "CHU Marrakech", minutes: null, value: 7.1, unit: "" }],
      zones: [{ key: "danger", ring: [[-8.41, 31.06]], km2: 120 }],
      exposed: 240_000,
    },
    lesson: null,
    links: [],
    trial: trial([line("beds", { need: 1200, region: 430, country: 5200, gapRegion: 770 })]),
    mayWrite: true,
    reopensAs: "computed",
    createdAt: "2027-01-01T07:00:00.000Z",
    createdBy: "m.tazi",
    createdByName: "Lt-Col. A. Tazi",
    updatedAt: "2027-01-01T08:00:00.000Z",
    history: [{ kind: "created", at: "2027-01-01T07:00:00.000Z", by: "m.tazi", byName: "Lt-Col. A. Tazi", status: "draft" }],
    ...over,
  };
}

const lecon = { text: "Les lits de réanimation manquent à plus de 100 km.", at: "2027-01-01T09:00:00.000Z", by: "m.tazi", byName: "Lt-Col. A. Tazi" };

describe("registre des scénarios — lectures de l'écran", () => {
  const liste = [
    scenario(),
    scenario({ id: "SIM-002", name: "Ammoniac Mohammédia", hazard: "plume", place: { label: "Usine", province: "Mohammadia", region: "Casablanca-Settat", ll: [-7.38, 33.69] }, status: "draft", result: null }),
    scenario({ id: "SIM-003", name: "Lâcher du barrage", hazard: "flood", status: "used", lesson: lecon, links: [{ kind: "plan", id: "PL-014", label: "ORSEC Séisme" }] }),
    scenario({ id: "SIM-004", name: "Feu Chefchaouen", hazard: "fire", status: "archived", result: null }),
    scenario({ id: "SIM-005", name: "Crue de l'Ourika", hazard: "flood", status: "used", lesson: lecon }),
  ];
  const ids = (over: Partial<typeof NO_FILTER>) => filterScenarios(liste, { ...NO_FILTER, ...over }).map((s) => s.id);

  it("compte par état", () => {
    expect(summarise(liste)).toEqual({ total: 5, draft: 1, computed: 1, used: 2, archived: 1 });
    expect(summarise([])).toEqual({ total: 0, draft: 0, computed: 0, used: 0, archived: 0 });
  });

  it("filtre par état, aléa et région, et cherche sans tenir compte des accents ni de la casse", () => {
    expect(ids({ status: "draft" })).toEqual(["SIM-002"]);
    expect(ids({ hazard: "flood" })).toEqual(["SIM-003", "SIM-005"]);
    expect(ids({ region: "Casablanca-Settat" })).toEqual(["SIM-002"]);
    expect(ids({ query: "seisme" })).toEqual(["SIM-001"]);
    expect(ids({ query: "sim-004" })).toEqual(["SIM-004"]);
    // La leçon écrite se cherche aussi.
    expect(ids({ query: "reanimation" })).toEqual(["SIM-003", "SIM-005"]);
    expect(ids({ status: "draft", query: "barrage" })).toEqual([]);
  });

  it("dit ce qui reste à faire : calculer, conclure, relier", () => {
    expect(toCompute(liste).map((s) => s.id)).toEqual(["SIM-002"]);
    expect(toConclude(liste).map((s) => s.id)).toEqual(["SIM-001"]);
    // Une leçon écrite qui n'a rien fait écrire reste ouverte ; celle qui a un lien, non.
    expect(openLessons(liste).map((s) => s.id)).toEqual(["SIM-005"]);
    expect(lastEvent(scenario())?.kind).toBe("created");
    expect(lastEvent(scenario({ history: [] }))).toBeNull();
  });

  it("un scénario joué est calculé et hors archive ; un bilan vide ne pose rien", () => {
    expect(played(scenario())).toBe(true);
    expect(played(scenario({ result: null }))).toBe(false);
    expect(played(scenario({ status: "archived" }))).toBe(false);
    expect(hasToll(scenario().toll)).toBe(true);
    expect(hasToll({ injured: 0, urgent: 0, dead: 0, sheltered: 0, units: 0 })).toBe(false);
  });

  it("les manques de l'épreuve : ceux de la région, puis ceux du pays entier", () => {
    const s = scenario({
      trial: trial([
        line("beds", { need: 1200, region: 430, country: 5200, gapRegion: 770 }),
        line("intensive", { need: 140, region: 12, country: 90, gapRegion: 128, gapCountry: 50 }),
        line("shelter", { need: 0, region: 900, country: 4000 }),
      ]),
    });
    expect(gapsOf(s).map((l) => l.key)).toEqual(["beds", "intensive"]);
    expect(countryGaps(s).map((l) => l.key)).toEqual(["intensive"]);
    // Un besoin nul ne manque jamais, même quand la région n'a rien.
    expect(gapsOf(scenario({ trial: trial([line("units", { need: 0, gapRegion: 0 })]) }))).toEqual([]);
  });
});

describe("registre des scénarios — ce qui a été joué face à la vigilance", () => {
  const veille = [{ region: "Marrakech-Safi", days: [4], hazards: [{ hazard: "quake", level: 4, days: [4] }, { hazard: "fire", level: 3, days: [3] }, { hazard: "flood", level: 2, days: [2] }] }] as unknown as RegionWatch[];
  const etat = (list: Scenario[], hazard: string, region = "Marrakech-Safi") => coverOf(list, ["Marrakech-Safi", "Souss-Massa"], veille).flat().find((c) => c.hazard === hazard && c.region === region)!;

  it("une vigilance haute sans scénario calculé est un manque ; en jaune, non", () => {
    expect(etat([scenario()], "quake")).toMatchObject({ state: "played", level: 4 });
    expect(etat([scenario({ status: "used", lesson: lecon })], "quake").state).toBe("used");
    expect(etat([scenario({ status: "draft", result: null })], "quake").state).toBe("draft");
    expect(etat([], "quake").state).toBe("missing");
    expect(etat([], "fire").state).toBe("missing");
    expect(etat([], "flood").state).toBe("none");
    // Le panache n'est pas mesuré par la veille : jamais de manque annoncé.
    expect(etat([], "plume")).toMatchObject({ state: "none", level: null });
    // Une région sans vigilance lue n'a pas de niveau.
    expect(etat([], "quake", "Souss-Massa")).toMatchObject({ state: "none", level: null });
    // Un scénario archivé ne compte pas comme joué.
    expect(etat([scenario({ status: "archived" })], "quake").state).toBe("missing");
  });
});

describe("registre des scénarios — le formulaire", () => {
  it("dit ce qui manque : nom, point posé, paramètres dans les bornes", () => {
    const d = contentOf(scenario());
    expect(draftChecks(d)).toEqual({ name: true, place: true, params: true, toll: true });
    expect(draftChecks({ ...d, name: "  ", place: { ...d.place, ll: null } })).toMatchObject({ name: false, place: false });
    expect(draftChecks({ ...d, params: { magnitude: 42, depthKm: 18 } }).params).toBe(false);
    // Un séisme se pose dans le domaine de l'équation d'intensité : magnitude 5 à 7,9, foyer à 5 km au moins (ADR 0104).
    expect(draftChecks({ ...d, params: { magnitude: 4.9, depthKm: 18 } }).params).toBe(false);
    expect(draftChecks({ ...d, params: { magnitude: 8, depthKm: 18 } }).params).toBe(false);
    expect(draftChecks({ ...d, params: { magnitude: 6.8, depthKm: 4 } }).params).toBe(false);
    expect(draftChecks({ ...d, params: { magnitude: 7.9, depthKm: 5 } }).params).toBe(true);
    expect(draftChecks({ ...d, toll: { injured: 0, urgent: 0, dead: 0, sheltered: 0, units: 0 } }).toll).toBe(false);
  });

  it("propose les valeurs du modèle de l'aléa, et aucun point", () => {
    const f = draftFor("fire");
    expect(f.place.ll).toBeNull();
    expect(f.params).toMatchObject({ windKmh: 25, fuel: "matorral", livePct: 80, horizonH: 6 });
    expect(draftFor("plume").params).toMatchObject({ spill: "large", windKmh: 15 });
    expect(draftFor("flood").params).toMatchObject({ source: "river" });
    expect(draftChecks(f).params).toBe(true);
  });

  it("une crue demande ce qui décrit l'eau de sa source, et changer de source garde ce qui se garde", () => {
    const c = draftFor("flood");
    expect(c.params).toEqual({ source: "river", flow: 1500, durationH: 6, horizonH: 12 });
    expect(fieldsOf("flood", c.params).map((f) => f.key)).toEqual(["flow", "durationH", "horizonH"]);
    expect(fieldsOf("flood", { source: "lake" }).map((f) => f.key)).toEqual(["volumeHm3", "durationH", "horizonH"]);
    expect(fieldsOf("flood", { source: "dam" }).map((f) => f.key)).toEqual(["volumeHm3", "damHeightM", "horizonH"]);
    expect(draftChecks(c).params).toBe(true);
    // Vers un déversement : la durée et l'horizon restent, le débit part, le volume prend sa valeur de départ.
    const lac = floodParamsFor("lake", { ...c.params, durationH: 9, horizonH: 24 });
    expect(lac).toEqual({ source: "lake", volumeHm3: 50, durationH: 9, horizonH: 24 });
    // Vers une rupture de barrage : le volume reste, la hauteur d'eau prend sa valeur de départ.
    expect(floodParamsFor("dam", { ...lac, volumeHm3: 53 })).toEqual({ source: "dam", volumeHm3: 53, damHeightM: 40, horizonH: 24 });
    expect(draftChecks({ ...c, params: lac }).params).toBe(true);
    // Hors bornes, ou sans ce que la source demande : le formulaire n'envoie pas.
    expect(draftChecks({ ...c, params: { ...lac, volumeHm3: 0 } }).params).toBe(false);
    expect(draftChecks({ ...c, params: { source: "dam", volumeHm3: 53, horizonH: 6 } }).params).toBe(false);
  });

  it("un tsunami part d'une faille connue ; un séisme libre demande sa source entière", () => {
    const t = draftFor("tsunami");
    expect(t.params).toEqual({ horizonH: 4, fault: "hsf" });
    expect(fieldsOf("tsunami", t.params).map((f) => f.key)).toEqual(["horizonH"]);
    expect(draftChecks(t).params).toBe(true);
    // Le séisme libre : magnitude, géométrie et épicentre, chacun dans ses bornes.
    const free = { ...t, params: { fault: "custom" as const, horizonH: 4 } };
    expect(fieldsOf("tsunami", free.params).map((f) => f.key)).toEqual(["magnitude", "strikeDeg", "dipDeg", "topKm", "srcLat", "srcLng", "horizonH"]);
    expect(draftChecks(free).params).toBe(false);
    const whole = { magnitude: 7.5, strikeDeg: 60, dipDeg: 35, topKm: 5, srcLat: 35.8, srcLng: -9.9 };
    expect(draftChecks({ ...free, params: { ...free.params, ...whole } }).params).toBe(true);
    expect(draftChecks({ ...free, params: { ...free.params, ...whole, magnitude: 9.5 } }).params).toBe(false);
    expect(draftChecks({ ...free, params: { ...free.params, ...whole, horizonH: 12 } }).params).toBe(false);
  });

  it("envoie des bords nettoyés, sans note vide", () => {
    const d = { ...contentOf(scenario()), name: " Séisme ", note: "  " };
    expect(bodyOf(d)).toMatchObject({ name: "Séisme", place: { label: "Épicentre Al Haouz", region: "Marrakech-Safi" } });
    expect(bodyOf(d)).not.toHaveProperty("note");
    expect(bodyOf({ ...d, note: " Étude " })).toMatchObject({ note: "Étude" });
    // Un lieu sans libellé ne porte pas de champ vide.
    expect(bodyOf({ ...d, place: { ll: [-8, 31] } })).not.toHaveProperty("place.label");
  });

  it("reprend la fiche telle quelle : le contenu renvoyé est celui qu'on a lu", () => {
    const s = scenario();
    expect(bodyOf(contentOf(s))).toMatchObject({ name: s.name, hazard: s.hazard, params: s.params, toll: s.toll });
  });
});

type Etat = ScenariosSlice & { permissions: Permissions };

function magasin(permissions: Permissions = null) {
  return create<Etat>()((set, get, api) => ({
    permissions,
    // La tranche ne lit que `permissions` et ses propres champs.
    ...createScenariosSlice(set as never, get as never, api as never),
  }));
}

function registre(over: Partial<ScenariosRegisterView> = {}): ScenariosRegisterView {
  return { scenarios: [], canCreate: true, canDelete: false, region: null, ...over };
}

const ok = (data: ScenariosRegisterView) => ({ data, response: new Response(null, { status: 200 }) });
const refus = (status: number, message?: string) => ({ data: undefined, error: message ? { message } : undefined, response: new Response(null, { status }) });
const nouveau = bodyOf({ ...draftFor("fire"), name: "Feu Chefchaouen", place: { ll: [-5.26, 35.17] } });

beforeEach(() => {
  for (const f of Object.values(serveur)) f.mockReset();
});

describe("registre des scénarios — la tranche du magasin", () => {
  it("droits inconnus : on attend ; rôle sans scenarios:view : aucune requête", async () => {
    const attente = magasin(null);
    await attente.getState().loadScenarios();
    expect(attente.getState().scenariosStatus).toBe("idle");
    const sans = magasin(["damage:view"]);
    await sans.getState().loadScenarios();
    expect(sans.getState().scenariosStatus).toBe("denied");
    expect(serveur.getScenarios).not.toHaveBeenCalled();
  });

  it("lit le registre ; un serveur muet garde le dernier registre affiché", async () => {
    const s = magasin(["scenarios:view"]);
    serveur.getScenarios.mockResolvedValueOnce(ok(registre({ scenarios: [scenario()] })));
    await s.getState().loadScenarios();
    expect(s.getState().scenariosStatus).toBe("ready");
    serveur.getScenarios.mockRejectedValueOnce(new Error("réseau"));
    await s.getState().loadScenarios();
    expect(s.getState().scenariosStatus).toBe("ready");
    expect(s.getState().scenariosRegister?.scenarios).toHaveLength(1);
  });

  it("un geste abouti remplace le registre ; un refus dit pourquoi", async () => {
    const s = magasin(["scenarios:view", "scenarios:create", "scenarios:update"]);
    serveur.createScenario.mockResolvedValueOnce(ok(registre({ scenarios: [scenario({ id: "SIM-031" })] })));
    expect(await s.getState().createScenario(nouveau)).toEqual({ ok: true });
    expect(s.getState().scenariosRegister?.scenarios[0].id).toBe("SIM-031");
    serveur.createScenario.mockResolvedValueOnce(refus(400));
    expect(await s.getState().createScenario(nouveau)).toEqual({ ok: false, reason: "invalid" });
    serveur.setScenarioStatus.mockResolvedValueOnce(refus(403));
    expect(await s.getState().setScenarioStatus("SIM-031", "archived")).toEqual({ ok: false, reason: "denied" });
    serveur.deleteScenario.mockRejectedValueOnce(new Error("réseau"));
    expect(await s.getState().deleteScenario("SIM-031")).toEqual({ ok: false, reason: "network" });
    // Le motif du serveur, quand il en écrit un, est rendu tel quel.
    serveur.writeScenarioLesson.mockResolvedValueOnce(refus(409, "La leçon s'écrit après le calcul."));
    expect(await s.getState().writeScenarioLesson("SIM-031", "x")).toEqual({ ok: false, reason: "conflict", message: "La leçon s'écrit après le calcul." });
    expect(s.getState().scenariosRegister?.scenarios[0].id).toBe("SIM-031");
  });

  it("un scénario changé (409) ou retiré (404) ailleurs fait relire le registre", async () => {
    const s = magasin(["scenarios:view", "scenarios:create"]);
    serveur.getScenarios.mockResolvedValue(ok(registre()));
    serveur.linkScenario.mockResolvedValueOnce(refus(409));
    expect(await s.getState().linkScenario("SIM-001", { kind: "plan", id: "PL-014", label: "ORSEC" })).toEqual({ ok: false, reason: "conflict" });
    await vi.waitFor(() => expect(serveur.getScenarios).toHaveBeenCalledTimes(1));
    serveur.editScenario.mockResolvedValueOnce(refus(404));
    expect(await s.getState().editScenario("SIM-001", nouveau)).toEqual({ ok: false, reason: "missing" });
    await vi.waitFor(() => expect(serveur.getScenarios).toHaveBeenCalledTimes(2));
  });

  it("une lecture partie avant un geste ne ramène pas l'état d'avant", async () => {
    const s = magasin(["scenarios:view", "scenarios:create"]);
    let rendre: (v: unknown) => void = () => {};
    serveur.getScenarios.mockReturnValueOnce(new Promise((r) => (rendre = r)));
    const lecture = s.getState().loadScenarios();
    serveur.createScenario.mockResolvedValueOnce(ok(registre({ scenarios: [scenario({ id: "SIM-032" })] })));
    await s.getState().createScenario(nouveau);
    rendre(ok(registre()));
    await lecture;
    expect(s.getState().scenariosRegister?.scenarios.map((x) => x.id)).toEqual(["SIM-032"]);
  });
});
