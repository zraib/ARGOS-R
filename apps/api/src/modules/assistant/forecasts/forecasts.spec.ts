// ============================================================================
// IRIS — prévisions côté serveur : moteur de règles de la situation (repris
// du poste avec ses tests), lecture bornée des réponses du modèle.
// ============================================================================

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Hospital, Incident, Unit } from "@/modules/domain/domain.service";
import type { DashStats } from "@/modules/domain/domain.analytics";
import type { EquipItem } from "@/modules/domain/catalog.data";
import type { RiskContext } from "@/modules/domain/risk.types";
import { computeSituationalAwarenessFallback, parseSituation, situationPrompt } from "@/modules/assistant/forecasts/situation";
import { parseRiskForecast, riskForecastPrompt } from "@/modules/assistant/forecasts/risk-forecast";
import { SA_TEXT_KEYS, type SaPhrase, type SaText, type SituationalAwareness } from "@/modules/assistant/forecasts/situation.types";

const NOW = Date.parse("2026-12-01T09:00:00Z");

const inc = (id: string, over: Partial<Incident> = {}): Incident =>
  ({ id, type: "flood", titre: id, region: "Souss-Massa", sev: "high", st: "open", time: "08:10", ll: [-9.6, 30.4], x: 0, y: 0, ...over }) as Incident;

const hop = (id: string, over: Partial<Hospital> = {}): Hospital =>
  ({
    id, nom: id, ville: "Agadir", lits: 100, occ: 0, rea: 10, reaOcc: 0, staff: 0, amb: 0, heli: 0, x: 0, y: 0, ll: [-9.6, 30.4],
    reportedAt: "2026-12-01T08:00:00Z", ...over,
  }) as Hospital;

const calcul = (over: { incidents?: Incident[]; hospitals?: Hospital[]; units?: Unit[]; equipment?: EquipItem[] } = {}) =>
  computeSituationalAwarenessFallback({ incidents: [], hospitals: [], units: [], dashStats: null, now: NOW, ...over });

const estPhrase = (t: SaText): t is SaPhrase => typeof t !== "string";
const cle = (t: SaText) => (estPhrase(t) ? t.key : null);
const textesDuMoteur = (sa: SituationalAwareness): SaText[] => [sa.synthese, ...sa.facteursCritiques.map((f) => f.label), ...sa.risquesProchaines.map((r) => r.type)];

describe("situation — moteur de règles : des phrases du dictionnaire, jamais du texte rédigé", () => {
  it("station vide : niveau calme, synthèse et libellés désignés par leur clé", () => {
    const sa = calcul();
    expect(sa.niveauGlobal).toBe("calme");
    expect(sa.synthese).toEqual({ key: "syn_calm", vars: { total: 0 } });
    expect(sa.facteursCritiques.map((f) => cle(f.label))).toEqual(["fac_none"]);
    expect(sa.risquesProchaines.map((r) => [r.horizon, cle(r.type), cle(r.zone)])).toEqual([
      ["2h", "risk_stable", "zone_national"],
      ["6h", "risk_stable", "zone_national"],
      ["24h", "risk_stable", "zone_national"],
    ]);
  });

  it("quel que soit le niveau, aucun texte du moteur n'est une chaîne libre", () => {
    const cas = [
      calcul(),
      calcul({ incidents: [inc("A", { sev: "medium" }), inc("B", { sev: "medium" })] }),
      calcul({ incidents: [inc("A"), inc("B", { sev: "low" })], hospitals: [hop("H", { occ: 70 })] }),
      calcul({ incidents: [inc("A"), inc("B"), inc("C", { type: "earthquake" })], hospitals: [hop("H", { occ: 93 })] }),
    ];
    expect(cas.map((sa) => sa.niveauGlobal)).toEqual(["calme", "surveillance", "vigilance", "alerte_rouge"]);
    for (const sa of cas) {
      for (const t of textesDuMoteur(sa)) {
        expect(estPhrase(t)).toBe(true);
        expect(SA_TEXT_KEYS).toContain(cle(t));
      }
    }
  });

  it("alerte rouge : incidents critiques, pire occupation déclarée, région la plus exposée", () => {
    const sa = calcul({ incidents: [inc("A"), inc("B"), inc("C", { region: "Marrakech-Safi" })], hospitals: [hop("H1", { occ: 93 }), hop("H2", { occ: 40 })] });
    expect(sa.niveauGlobal).toBe("alerte_rouge");
    expect(sa.synthese).toEqual({ key: "syn_red", vars: { n: 3, p: 93, lieu: "Souss-Massa" } });
  });

  it("alerte rouge sans établissement déclaré : la phrase ne cite aucun taux d'occupation", () => {
    const sa = calcul({ incidents: [inc("A"), inc("B"), inc("C")], hospitals: [hop("muet", { occ: 0, reportedAt: undefined })] });
    expect(sa.synthese).toEqual({ key: "syn_red_no_hospital", vars: { n: 3, lieu: "Souss-Massa" } });
  });

  it("la redirection ne compte pas un établissement qui n'a rien déclaré", () => {
    const sa = calcul({ hospitals: [hop("muet", { reportedAt: undefined }), hop("declare", { lits: 200, occ: 100 })] });
    expect(sa.predictions.redirection).toEqual({ nHopitaux: 1, litsRedirigeables: 100 });
  });

  it("alerte rouge sans région saisie : pas de zone prioritaire", () => {
    const sansRegion = [inc("A", { region: "" }), inc("B", { region: "" }), inc("C", { region: "" })];
    const sa = calcul({ incidents: sansRegion, hospitals: [hop("H", { occ: 93 })] });
    expect(sa.synthese).toEqual({ key: "syn_red_no_zone", vars: { n: 3, p: 93 } });
    expect(sa.risquesProchaines.find((r) => r.horizon === "24h")?.zone).toEqual({ key: "zone_unknown" });
    expect(calcul({ incidents: sansRegion }).synthese).toEqual({ key: "syn_red_bare", vars: { n: 3 } });
  });

  it("vigilance et surveillance : les incidents clos ne comptent pas", () => {
    const vigilance = calcul({ incidents: [inc("A"), inc("B", { sev: "low" }), inc("clos", { st: "closed" })], hospitals: [hop("H", { occ: 70 })] });
    expect(vigilance.synthese).toEqual({ key: "syn_vigilance", vars: { total: 2, n: 1 } });
    expect(calcul({ incidents: [inc("A", { sev: "medium" }), inc("B", { sev: "medium" })] }).synthese).toEqual({ key: "syn_surveillance", vars: { total: 2 } });
  });

  it("facteurs critiques : la valeur est un nombre, sa nature est dite", () => {
    const sa = calcul({ incidents: [inc("A"), inc("B")], hospitals: [hop("CHU Hassan II", { occ: 93 })], units: [{ id: "U1", readiness: 20 } as Unit] });
    const facteurs = Object.fromEntries(sa.facteursCritiques.map((f) => [cle(f.label), f]));
    expect(facteurs.fac_hospital_load).toMatchObject({ label: { key: "fac_hospital_load", vars: { nom: "CHU Hassan II", ville: "Agadir" } }, value: 93, unit: "pct", impact: "haut" });
    expect(facteurs.fac_critical_many).toMatchObject({ value: 2, impact: "haut" });
    expect(facteurs.fac_readiness_low).toMatchObject({ value: 20, unit: "pct", impact: "haut" });
  });

  it("parts régionales : pondérées par la gravité, elles font 100 % toutes régions confondues", () => {
    const sa = calcul({ incidents: [inc("A"), inc("B"), inc("C", { region: "Oriental", sev: "medium" }), inc("D", { region: "Rabat-Salé-Kénitra", sev: "low" })] });
    expect(sa.pointsChauds.map((p) => [p.region, Math.round(p.poids * 100)])).toEqual([["Souss-Massa", 80], ["Oriental", 16], ["Rabat-Salé-Kénitra", 4]]);
  });

  it("saturation : le délai suit les admissions attendues dans la région, jamais une pente fixe", () => {
    const evolution = [{ d: "30/11", opened: 2, closed: 0 }, { d: "01/12", opened: 2, closed: 0 }];
    const avec = (hospitals: Hospital[]) =>
      computeSituationalAwarenessFallback({ incidents: [inc("A")], hospitals, units: [], dashStats: { evolution } as DashStats, now: NOW }).predictions;
    // 12 patients par jour, 55 % hospitalisés : 6,6 lits par jour pour la région.
    const agadir = hop("Agadir", { region: "Souss-Massa", occ: 93 });
    const rabat = hop("Rabat", { region: "Rabat-Salé-Kénitra", occ: 94 });
    expect(avec([rabat]).nextSat).toMatchObject({ id: "Rabat", minutesUntilSat: 48 * 60 });
    expect(avec([rabat, agadir]).nextSat).toMatchObject({ id: "Agadir", alreadySat: false, minutesUntilSat: 437 });
    expect(avec([rabat, agadir, hop("Plein", { region: "Oriental", occ: 97 })]).nextSat).toMatchObject({ id: "Plein", alreadySat: true, minutesUntilSat: 0 });
  });

  it("saturation lointaine : aucun risque hospitalier annoncé à 2 h", () => {
    const sa = calcul({ incidents: [inc("A")], hospitals: [hop("Rabat", { region: "Rabat-Salé-Kénitra", occ: 93 })] });
    expect(sa.risquesProchaines.map((r) => cle(r.type))).not.toContain("risk_hospital_sat");
    expect(sa.facteursCritiques.map((f) => cle(f.label))).toContain("fac_hospital_load");
  });

  it("déclarations en hausse : deux comptes, pas un pourcentage", () => {
    const evolution = [1, 1, 5, 8].map((opened, i) => ({ d: `${i}`, opened, closed: 0 }));
    const sa = computeSituationalAwarenessFallback({ incidents: [inc("A")], hospitals: [], units: [], dashStats: { evolution } as DashStats, now: NOW });
    expect(sa.facteursCritiques.find((f) => cle(f.label) === "fac_worsening")).toMatchObject({ label: { vars: { n: 2 } }, value: 13 });
  });

  it("ruptures de stock : la désignation est une donnée, l'état une phrase", () => {
    const article = (id: string, over: Partial<EquipItem>): EquipItem => ({ id, desig: id, cat: "logistique", stock: 0, threshold: 5, cond: "ok", ...over }) as EquipItem;
    const sa = calcul({
      equipment: [article("Citerne souple", { cond: "oos", stock: 4 }), article("Groupe électrogène", { cond: "repair", stock: 1 }), article("Couvertures", { stock: 2 }), article("Tentes", { stock: 50 })],
    });
    expect(sa.predictions.stockCritique.ruptures).toEqual([{ key: "stock_oos", vars: { nom: "Citerne souple" } }, { key: "stock_repair", vars: { nom: "Groupe électrogène" } }, "Couvertures"]);
  });
});

describe("situation — réponse du modèle : texte libre gardé, repli sur les phrases du moteur", () => {
  const entree = { incidents: [inc("A")], hospitals: [hop("H", { occ: 50 })], units: [], dashStats: null, now: NOW };
  const regles = computeSituationalAwarenessFallback(entree);

  it("la consigne porte les données réelles", () => {
    expect(situationPrompt(entree)).toContain("CONTEXTE RÉEL");
  });

  it("la synthèse et les libellés du modèle restent des chaînes ; un champ manquant prend la phrase du moteur", () => {
    const texte = JSON.stringify({
      niveauGlobal: "vigilance",
      scoreGlobal: 52,
      synthese: "Vigilance : crue en cours dans le Souss.",
      facteursCritiques: [{ label: "Routes coupées", type: "blocage", impact: "haut", value: "Vallée du Souss" }],
    });
    const sa = parseSituation(`Voici l'analyse :\n${texte}`, regles, "qwen2.5:14b");
    expect(sa).not.toBeNull();
    expect(sa).toMatchObject({ fromAI: true, synthese: "Vigilance : crue en cours dans le Souss.", modelName: "qwen2.5:14b" });
    expect(sa?.facteursCritiques[0]).toMatchObject({ label: "Routes coupées", value: "Vallée du Souss" });
  });

  it("un texte trop long est coupé entre deux mots, et le dit", () => {
    const valeur = (value: string) => parseSituation(JSON.stringify({ facteursCritiques: [{ label: "Surcharge hospitalière", value }] }), regles, "m")!.facteursCritiques[0].value;
    expect(valeur("Hôpital Militaire Avicenne")).toBe("Hôpital Militaire Avicenne");
    expect(valeur("Province d'Al Haouz et vallée de l'Ourika, communes d'Asni et d'Imlil")).toBe("Province d'Al Haouz et vallée de l'Ourika, communes d'Asni…");
    const synthese = parseSituation(JSON.stringify({ synthese: "critique ".repeat(40) }), regles, "m")!.synthese as string;
    expect(synthese.length).toBeLessThanOrEqual(200);
    expect(synthese).toMatch(/critique…$/);
  });

  it("un chiffre avancé par le modèle n'est jamais affiché : il comptait faux", () => {
    const sa = parseSituation(
      JSON.stringify({
        synthese: "11 incidents ouverts, surcharge hospitalière.",
        facteursCritiques: [{ label: "Unités déployées", value: "9 sur 12" }, { label: "Séismes", value: 4 }],
      }),
      regles,
      "m",
    )!;
    expect(sa.synthese).toEqual(regles.synthese);
    expect(sa.facteursCritiques.map((f) => f.value)).toEqual([undefined, undefined]);
  });

  it("les risques imminents restent ceux des règles : le modèle en inventait, avec leur lieu", () => {
    const tempete = { horizon: "24h", type: "tempête côtière", niveau: "modere", probabilitePct: 70, zone: "Port de Tanger Med" };
    expect(parseSituation(JSON.stringify({ scoreGlobal: 60, risquesProchaines: [tempete] }), regles, "m")!.risquesProchaines).toEqual(regles.risquesProchaines);
    expect(parseSituation(JSON.stringify({ risquesProchaines: [tempete] }), regles, "m")).toBeNull();
  });

  it("les chiffres restent ceux des règles, même si le modèle en envoie d'autres", () => {
    const region = { region: "Marrakech-Safi", poids: 0.67, nIncidents: 1 };
    const sa = parseSituation(
      JSON.stringify({ scoreGlobal: 85, niveauGlobal: "calme", pointsChauds: [region, region], predictions: { besoinHMC: { nombre: 50, litsParHMC: 20, litsTotal: 100 } } }),
      regles,
      "m",
    )!;
    expect(sa.pointsChauds).toEqual(regles.pointsChauds);
    expect(sa.predictions).toEqual(regles.predictions);
    expect(sa).toMatchObject({ scoreGlobal: 85, niveauGlobal: "alerte_rouge" });
  });

  it("un identifiant rendu à la place d'un texte devient une phrase", () => {
    const sa = parseSituation(
      JSON.stringify({
        facteursCritiques: [{ label: "nouvel_incident" }, { label: "surcharge_hospitaliere" }],
      }),
      regles,
      "m",
    )!;
    expect(sa.facteursCritiques.map((f) => f.label)).toEqual(["Nouvel incident", { key: "fac_hospital_tension" }]);
  });

  it("sans synthèse rédigée, celle du moteur est gardée", () => {
    expect(estPhrase(parseSituation(JSON.stringify({ niveauGlobal: "calme", scoreGlobal: 10 }), regles, "m")!.synthese)).toBe(true);
  });

  it("un objet sans aucun champ attendu n'est pas une analyse du modèle", () => {
    expect(parseSituation("{}", calcul(), "m")).toBeNull();
    expect(parseSituation('{"note":"ok"}', calcul(), "m")).toBeNull();
  });

  it("réponse illisible : rien (l'appelant garde le moteur de règles)", () => {
    expect(parseSituation("désolé, pas de JSON", regles, "m")).toBeNull();
  });
});

describe("risques — réponse du modèle bornée, références inventées supprimées", () => {
  const ctx: RiskContext = { incidents: [inc("INC-1")], hospitals: [hop("H1", { occ: 80 })], units: [], dashStats: null, now: NOW };

  it("la consigne porte les données réelles", () => {
    expect(riskForecastPrompt(ctx)).toContain("INC-1");
  });

  it("garde les prédictions valides, triées, et retire les identifiants qui n'existent pas", () => {
    const text = JSON.stringify([
      { kind: "zone", label: "Souss-Massa", level: "modere", score: 40, horizon: "6h", riskType: "Inondation", zoneLabel: "Souss-Massa", trend: "stable" },
      { kind: "incident.courant", label: "Crue", level: "eleve", score: 72, horizon: "2h", riskType: "Inondation", zoneLabel: "Taroudant", trend: "aggravation", linkedIncidentIds: ["INC-1", "INC-999"] },
      { kind: "planète", label: "invalide", level: "eleve", score: 50, horizon: "2h" },
      { kind: "zone", label: "Hors bornes", level: "eleve", score: 180, horizon: "2h" },
    ]);
    const preds = parseRiskForecast(`\`\`\`json\n${text}\n\`\`\``, ctx, NOW, "qwen2.5:14b");
    expect(preds?.map((p) => p.score)).toEqual([72, 40]);
    expect(preds?.[0]).toMatchObject({ origin: "ai_model", aiModelName: "qwen2.5:14b", linkedIncidentIds: ["INC-1"] });
  });

  it("aucune prédiction valide : rien (l'appelant garde le moteur déterministe)", () => {
    expect(parseRiskForecast("[]", ctx, NOW, "m")).toBeNull();
    expect(parseRiskForecast("pas de JSON", ctx, NOW, "m")).toBeNull();
  });
});

describe("situation — mêmes phrases que l'écran", () => {
  // L'écran écrit chaque phrase depuis son dictionnaire : une clé rendue ici et
  // absente de la liste du poste s'afficherait vide.
  const typesWeb = join(__dirname, "../../../../../web/src/lib/ai/situational/types.ts");
  (existsSync(typesWeb) ? it : it.skip)("la liste des clés est celle du poste", () => {
    const src = readFileSync(typesWeb, "utf8");
    const bloc = /export const SA_TEXT_KEYS = \[([\s\S]*?)\] as const/.exec(src)?.[1] ?? "";
    const cles = [...bloc.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    expect([...cles].sort()).toEqual([...SA_TEXT_KEYS].sort());
  });
});
