// ============================================================================
// IRIS — Copilot · ce qui s'annonce vient de la vigilance, et de rien d'autre
//
//   - la réponse porte la mesure, le jour, le lieu et le niveau du tableau ;
//   - une région, une province ou une ville citée mène à sa région ;
//   - une source muette est dite, et l'absence de donnée n'est pas « calme » ;
//   - sans droit de lire la vigilance, aucune prévision n'est rendue ;
//   - « la zone la plus exposée » compte, elle ne note pas.
// ============================================================================

import { runLayer1, type CopilotData } from "@/modules/assistant/copilot";
import type { Incident, WatchView } from "@/modules/assistant/copilot/sources";

const DAYS = ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"];
type Region = WatchView["regions"][number];
type Hazard = Region["hazards"][number];

const hazard = (name: Hazard["hazard"], level: 1 | 2 | 3 | 4, peak: Partial<NonNullable<Hazard["peak"]>>): Hazard => ({
  hazard: name, level, days: DAYS.map(() => level),
  peak: { date: DAYS[1], from: DAYS[1], province: "Taroudant", measure: "rain", value: 62, ...peak },
});
const region = (name: string, level: Region["level"], hazards: Hazard[] = []): Region => ({
  region: name, population: 1, level, days: DAYS.map(() => level), hazards, means: {},
});

const watch = (over: Partial<WatchView> = {}): WatchView => ({
  at: "2027-01-01T08:00:00Z",
  days: DAYS,
  feeds: [{ source: "weather", ok: true, at: "2027-01-01T08:00:00Z" }, { source: "rivers", ok: true, at: null }, { source: "quakes", ok: true, at: null }],
  thresholds: {} as WatchView["thresholds"],
  regions: [
    region("Souss-Massa", 4, [
      hazard("rain", 3, {}),
      hazard("flood", 4, { measure: "discharge", value: 812.4, unit: "m3/s", site: "Oued Souss, Aoulouz" }),
    ]),
    region("Marrakech-Safi", 2, [hazard("wind", 2, { measure: "gust", value: 74, province: "Safi", from: DAYS[3] })]),
    region("L'Oriental", 1),
  ],
  provinces: [
    { province: "Taroudant", region: "Souss-Massa", ll: [-8.87, 30.47], days: DAYS.map(() => 4 as const), alerts: [{ hazard: "flood", days: DAYS.map(() => 4 as const) }] },
    { province: "Tiznit", region: "Souss-Massa", ll: [-9.73, 29.7], days: DAYS.map(() => 1 as const), alerts: [] },
    { province: "Safi", region: "Marrakech-Safi", ll: [-9.23, 32.3], days: DAYS.map(() => 2 as const), alerts: [{ hazard: "wind", days: DAYS.map(() => 2 as const) }] },
    { province: "Oujda-Angad", region: "L'Oriental", ll: [-1.91, 34.68], days: DAYS.map(() => 1 as const), alerts: [] },
  ],
  gaps: [{ kind: "no_plan", region: "Souss-Massa", hazard: "flood", level: 4, date: DAYS[1] }],
  changes: [],
  ...over,
});

const incident = (id: string, regionName: string, ll: [number, number], over: Partial<Incident> = {}): Incident =>
  ({ id, type: "flood", titre: `Crue ${id}`, region: regionName, sev: "medium", st: "prog", time: "2027-01-01T06:00:00Z", ll, x: 0, y: 0, ...over }) as Incident;

const data = (over: Partial<CopilotData> = {}): CopilotData => ({
  incidents: [], units: [], hospitals: [], shelters: [], movements: [], equipment: [], quakes: [],
  dashStats: null, alertLevel: 2, orsecBoard: null, watch: watch(), analytics: null, ...over,
});
const ask = (question: string, over: Partial<CopilotData> = {}) => runLayer1({ question, turns: [], lang: "fr" }, data(over));

describe("tout le pays", () => {
  it.each([
    "Ce qui s'annonce sur sept jours",
    "Quelles sont les prévisions ?",
    "Combien de régions en vigilance orange ?",
    "Quels risques dans les prochaines heures ?",
    "Quelles sont les prédictions de risques IA ?",
  ])("« %s » rend la vigilance", (q) => {
    const { answer } = ask(q);
    expect(answer.intent).toBe("outlook");
    expect(answer.text).toContain("rouge : **1**");
    expect(answer.text).toContain("**Souss-Massa** : crue en **rouge** dès le samedi 2 janvier : débit de 812,4 m³/s, Oued Souss, Aoulouz (Taroudant)");
    expect(answer.text).toContain("aucun plan en vigueur");
    expect(answer.text).not.toMatch(/score|probabilité|\/100/);
  });

  it("un aléa nommé ne montre que lui", () => {
    const { answer } = ask("Y a-t-il une vigilance vent ?");
    expect(answer.text).toContain("Marrakech-Safi");
    expect(answer.text).not.toContain("Souss-Massa");
  });

  it("les zones comptent les opérations en cours, pas un rang", () => {
    const { answer } = ask("Ce qui s'annonce", {
      incidents: [incident("INC-1", "Taroudant", [-8.9, 30.5]), incident("INC-2", "Agadir", [-9.5, 30.2], { st: "closed" })],
    });
    const zone = answer.blocks.cross?.zones?.[0];
    expect(zone).toMatchObject({ nom: "Souss-Massa", count: 1, ids: ["INC-1"], severity: "critique" });
  });

  it("une source muette est dite ; sans aucune donnée, le pays n'est pas déclaré calme", () => {
    const feeds: WatchView["feeds"] = [{ source: "weather", ok: false, at: null }];
    expect(ask("prévisions", { watch: watch({ feeds }) }).answer.text).toContain("sans réponse : météo");
    const blank = ask("prévisions", { watch: watch({ feeds, regions: [region("Souss-Massa", null)], gaps: [] }) }).answer.text;
    expect(blank).toContain("je ne peux pas dire si le pays est calme");
    expect(blank).not.toContain("Aucune région au-dessus du vert");
  });

  it("sans la vigilance, aucune prévision n'est rendue", () => {
    const { answer } = ask("prévisions", { watch: null });
    expect(answer.intent).toBe("outlook");
    expect(answer.text).toContain("aucune prévision à rapporter");
  });
});

describe("un lieu", () => {
  it.each([
    ["Risques dans le Souss ?", "Souss-Massa"],
    ["Vigilance à Safi", "Marrakech-Safi"],
    ["Prévisions pour l'Oriental", "L'Oriental"],
    ["Quel risque à Casablanca demain ?", "Marrakech-Safi"], // la province lue la plus proche
  ])("« %s » : %s", (q, name) => {
    const { answer } = ask(q);
    expect(answer.intent).toBe("outlook_region");
    expect(answer.text).toContain(`**${name}**`);
  });

  it("la province citée a sa propre ligne, même quand la région est en rouge", () => {
    expect(ask("vigilance Tiznit").answer.text).toContain("Province de **Tiznit** : rien au-dessus du vert.");
    expect(ask("vigilance Taroudant").answer.text).toContain("Province de **Taroudant** : crue en rouge.");
  });
});

describe("ce qui reste aux incidents", () => {
  const incidents = [
    incident("INC-1", "Taroudant", [-8.9, 30.5]),
    incident("INC-2", "Safi", [-9.2, 32.3], { sev: "high" }),
    incident("INC-3", "Taroudant", [-8.9, 30.5]),
    incident("INC-4", "Oujda", [-1.9, 34.6], { sev: "high", st: "closed" }),
  ];

  it("la zone la plus exposée : le plus d'incidents critiques en cours, avec ce qui s'y annonce", () => {
    const { answer } = ask("Quelle zone présente le plus grand niveau de risque ?", { incidents });
    expect(answer.intent).toBe("riskiest_zone");
    expect(answer.text).toContain("**Safi** : 1 incident(s) en cours, dont 1 critique(s)");
    expect(answer.text).toContain("Ce qui s'y annonce : vent en **jaune**");
    expect(answer.text).toContain("Ensuite : Taroudant (2, dont 0 critique(s))");
    expect(answer.text).not.toContain("Oujda");
    expect(answer.text).not.toContain("score");
  });

  it("les questions sur le passé ou sur un incident ne deviennent pas une prévision", () => {
    expect(ask("Résume les incidents des 7 derniers jours", { incidents }).answer.intent).not.toMatch(/outlook/);
    expect(ask("Quel est le risque sur INC-1 ?", { incidents }).answer.intent).not.toMatch(/outlook/);
    expect(ask("Liste des incidents d'incendie", { incidents }).answer.intent).not.toMatch(/outlook/);
  });
});

describe("ce que le modèle reçoit", () => {
  const sent = (q: string, over: Partial<CopilotData> = {}) => ask(q, over).messages.at(-1)!.content;

  it("le résumé à chaque question, le détail quand la question porte dessus", () => {
    expect(sent("état des hôpitaux")).toContain('"regions_en_rouge":["Souss-Massa"]');
    expect(sent("état des hôpitaux")).not.toContain("débit de 812,4");
    expect(sent("prévisions")).toContain("débit de 812,4 m³/s");
  });

  it("rien, quand le compte ne lit pas la vigilance", () => {
    expect(sent("état des hôpitaux", { watch: null })).toContain('"vigilance_sept_jours":null');
  });
});

describe("les pastilles proposées", () => {
  // « Quelle zone présente le plus grand risque ? » tombait sur les salutations
  // à cause du mot « présente » : une pastille doit mener à une vraie réponse.
  it("chaque question proposée, de proche en proche, mène à une vraie réponse", () => {
    const incidents = [incident("INC-1", "Taroudant", [-8.9, 30.5]), incident("INC-2", "Safi", [-9.2, 32.3], { sev: "high" })];
    const seen = new Set<string>();
    const dead: string[] = [];
    const queue = ["aide", "Ce qui s'annonce", "Quelles zones sont les plus touchées ?", "Situation globale", "Détail INC-1"];
    while (queue.length > 0) {
      const q = queue.shift()!;
      if (seen.has(q)) continue;
      seen.add(q);
      const { answer } = ask(q, { incidents });
      if (/^(greeting|social|unknown)$/.test(answer.intent)) dead.push(q);
      for (const s of answer.suggestions ?? []) queue.push(typeof s === "string" ? s : s.query);
    }
    expect(dead).toEqual([]);
    expect(seen.size).toBeGreaterThan(15);
  });
});
