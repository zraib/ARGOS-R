import { describe, expect, it, vi } from "vitest";
import { computeSituationalAwarenessAI, computeSituationalAwarenessFallback } from "@/lib/ai/situational/engine";
import { saFactorValue, saText, type SaFormat } from "@/lib/ai/situational/text";
import { SA_TEXT_KEYS, type SaPhrase, type SaText, type SituationalAwareness } from "@/lib/ai/situational/types";
import { formatNumber, formatPercent } from "@/lib/i18n/format";
import { ANTICIPATION_FR } from "@/lib/i18n/areas/anticipation.fr";
import { ANTICIPATION_EN } from "@/lib/i18n/areas/anticipation.en";
import { ANTICIPATION_AR } from "@/lib/i18n/areas/anticipation.ar";
import type { EquipItem } from "@/lib/data/modules";
import type { LlmProviderConfig } from "@/lib/ai/config";
import type { Hospital, Incident, Lang, Unit } from "@/lib/types";

// ============================================================================
// Conscience situationnelle — le moteur de règles ne rédige rien.
//
// Chaque texte qu'il rend est une phrase du dictionnaire désignée par sa clé :
// l'écran l'écrit dans la langue de l'interface. Ces tests tiennent les deux
// bouts — la phrase choisie par le moteur, et la chaîne écrite en français, en
// anglais et en arabe.
// ============================================================================

// Le modèle est simulé : aucun test ne dépend d'un runtime IA lancé.
const reponseModele = vi.hoisted(() => ({ texte: "" }));
vi.mock("@/lib/ai/provider", () => ({
  chatComplete: async () => ({ ok: true, text: reponseModele.texte, provider: "test" }),
}));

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

const fmt = (lang: Lang): SaFormat => ({
  n: (v, opts) => formatNumber(v, opts, lang),
  pct: (points) => formatPercent(points, 0, lang),
});

const estPhrase = (t: SaText): t is SaPhrase => typeof t !== "string";
const cle = (t: SaText) => (estPhrase(t) ? t.key : null);

/** Tous les textes qu'un résultat donne à lire, hors noms de lieux repris des données. */
const textesDuMoteur = (sa: SituationalAwareness): SaText[] => [
  sa.synthese,
  ...sa.facteursCritiques.map((f) => f.label),
  ...sa.risquesProchaines.map((r) => r.type),
];

const DICTS = { fr: ANTICIPATION_FR.pred.sa, en: ANTICIPATION_EN.pred.sa, ar: ANTICIPATION_AR.pred.sa } as const;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("moteur de règles — des phrases du dictionnaire, jamais du texte rédigé", () => {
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
        expect(estPhrase(t), JSON.stringify(t)).toBe(true);
        expect(SA_TEXT_KEYS).toContain(cle(t));
      }
    }
  });

  it("alerte rouge : incidents critiques, pire occupation déclarée, région la plus exposée", () => {
    const sa = calcul({
      incidents: [inc("A"), inc("B"), inc("C", { region: "Marrakech-Safi" })],
      hospitals: [hop("H1", { occ: 93 }), hop("H2", { occ: 40 })],
    });
    expect(sa.niveauGlobal).toBe("alerte_rouge");
    expect(sa.synthese).toEqual({ key: "syn_red", vars: { n: 3, p: 93, lieu: "Souss-Massa" } });
  });

  it("alerte rouge sans établissement déclaré : la phrase ne cite aucun taux d'occupation", () => {
    const sa = calcul({ incidents: [inc("A"), inc("B"), inc("C")], hospitals: [hop("muet", { occ: 0, reportedAt: undefined })] });
    expect(sa.niveauGlobal).toBe("alerte_rouge");
    expect(sa.synthese).toEqual({ key: "syn_red_no_hospital", vars: { n: 3, lieu: "Souss-Massa" } });
  });

  it("alerte rouge sans région saisie : pas de zone prioritaire, et l'écran reçoit une région vide", () => {
    const sansRegion = [inc("A", { region: "" }), inc("B", { region: "" }), inc("C", { region: "" })];
    const sa = calcul({ incidents: sansRegion, hospitals: [hop("H", { occ: 93 })] });
    expect(sa.synthese).toEqual({ key: "syn_red_no_zone", vars: { n: 3, p: 93 } });
    expect(sa.pointsChauds.map((h) => h.region)).toEqual([""]);
    expect(sa.risquesProchaines.find((r) => r.horizon === "24h")?.zone).toEqual({ key: "zone_unknown" });
    expect(calcul({ incidents: sansRegion }).synthese).toEqual({ key: "syn_red_bare", vars: { n: 3 } });
  });

  it("vigilance et surveillance : les comptes d'incidents actifs, sans les incidents clos", () => {
    const vigilance = calcul({ incidents: [inc("A"), inc("B", { sev: "low" }), inc("clos", { st: "closed" })], hospitals: [hop("H", { occ: 70 })] });
    expect(vigilance.synthese).toEqual({ key: "syn_vigilance", vars: { total: 2, n: 1 } });
    const surveillance = calcul({ incidents: [inc("A", { sev: "medium" }), inc("B", { sev: "medium" })] });
    expect(surveillance.synthese).toEqual({ key: "syn_surveillance", vars: { total: 2 } });
  });

  it("facteurs critiques : la valeur est un nombre, sa nature est dite", () => {
    const sa = calcul({
      incidents: [inc("A"), inc("B")],
      hospitals: [hop("CHU Hassan II", { occ: 93 })],
      units: [{ id: "U1", readiness: 0.2 } as Unit],
    });
    const facteurs = Object.fromEntries(sa.facteursCritiques.map((f) => [cle(f.label), f]));
    expect(facteurs.fac_hospital_load).toMatchObject({
      label: { key: "fac_hospital_load", vars: { nom: "CHU Hassan II", ville: "Agadir" } },
      value: 93,
      unit: "pct",
      impact: "haut",
    });
    expect(facteurs.fac_critical_many).toMatchObject({ value: 2, impact: "haut" });
    expect(facteurs.fac_critical_many.unit).toBeUndefined();
    expect(facteurs.fac_readiness_low).toMatchObject({ value: 20, unit: "pct", impact: "haut" });
  });

  it("un hôpital sans ville : la phrase sans parenthèse vide", () => {
    const sa = calcul({ hospitals: [hop("HMC 3", { occ: 90, ville: "" })] });
    expect(sa.facteursCritiques[0].label).toEqual({ key: "fac_hospital_load_no_city", vars: { nom: "HMC 3" } });
    expect(sa.risquesProchaines[0].zone).toEqual({ key: "zone_hospital_network" });
  });

  it("ruptures de stock : la désignation est une donnée, l'état une phrase", () => {
    const article = (id: string, over: Partial<EquipItem>): EquipItem =>
      ({ id, desig: id, cat: "logistique", stock: 0, threshold: 5, cond: "ok", ...over }) as EquipItem;
    const sa = calcul({
      equipment: [
        article("Citerne souple", { cond: "oos", stock: 4 }),
        article("Groupe électrogène", { cond: "repair", stock: 1 }),
        article("Couvertures", { stock: 2 }),
        article("Tentes", { stock: 50 }),
      ],
    });
    expect(sa.predictions.stockCritique.ruptures).toEqual([
      { key: "stock_oos", vars: { nom: "Citerne souple" } },
      { key: "stock_repair", vars: { nom: "Groupe électrogène" } },
      "Couvertures",
    ]);
  });
});

describe("écriture des phrases — dans la langue de l'interface", () => {
  const rouge: SaPhrase = { key: "syn_red", vars: { n: 3, p: 93, lieu: "Marrakech-Safi" } };

  it("français : libellé d'abord, espaces insécables, pourcentage au format de la langue", () => {
    expect(saText(rouge, DICTS.fr, fmt("fr"))).toBe(
      "Incidents critiques : 3 · hôpital le plus chargé : 93 % · priorité : Marrakech-Safi.",
    );
    // Juste à 1 comme à 0 : aucun accord ne dépend du nombre.
    expect(saText({ key: "syn_red_bare", vars: { n: 1 } }, DICTS.fr, fmt("fr"))).toBe("Incidents critiques : 1.");
    expect(saText({ key: "syn_calm", vars: { total: 0 } }, DICTS.fr, fmt("fr"))).toBe("Situation maîtrisée · incidents actifs : 0.");
  });

  it("anglais et arabe : la même phrase, sans un mot de français", () => {
    expect(saText(rouge, DICTS.en, fmt("en"))).toBe("Critical incidents: 3 · most loaded hospital: 93% · priority: Marrakech-Safi.");
    const ar = saText(rouge, DICTS.ar, fmt("ar"));
    expect(ar).toMatch(/[؀-ۿ]/);
    expect(ar).toContain("Marrakech-Safi");
    expect(ar.replace("Marrakech-Safi", "")).not.toMatch(/[A-Za-zÀ-ÿ]/);
  });

  it("les grands nombres prennent les séparateurs de la langue", () => {
    const phrase: SaPhrase = { key: "syn_surveillance", vars: { total: 1250 } };
    expect(saText(phrase, DICTS.fr, fmt("fr"))).toContain("1 250");
    expect(saText(phrase, DICTS.en, fmt("en"))).toContain("1,250");
  });

  it("un texte libre (modèle, désignation d'article) s'écrit tel quel", () => {
    expect(saText("Crue de l'oued Souss — renforts demandés.", DICTS.ar, fmt("ar"))).toBe("Crue de l'oued Souss — renforts demandés.");
  });

  it("chaque phrase du moteur existe dans les trois langues, avec les mêmes variables", () => {
    for (const lang of ["fr", "en", "ar"] as const) expect(Object.keys(DICTS[lang]).sort()).toEqual([...SA_TEXT_KEYS].sort());
    for (const k of SA_TEXT_KEYS) {
      expect(placeholders(DICTS.en[k]), k).toEqual(placeholders(DICTS.fr[k]));
      expect(placeholders(DICTS.ar[k]), k).toEqual(placeholders(DICTS.fr[k]));
    }
  });

  it("aucun gabarit français ne garde « (s) », « % » collé ou « : » sans insécable", () => {
    for (const k of SA_TEXT_KEYS) {
      expect(DICTS.fr[k], k).not.toMatch(/\(s\)|\S%| [:%]/);
    }
  });

  it("valeur d'un facteur : pourcentage, variation signée, compte, texte du modèle", () => {
    expect(saFactorValue({ value: 93, unit: "pct" }, fmt("fr"))).toBe("93 %");
    expect(saFactorValue({ value: 93, unit: "pct" }, fmt("en"))).toBe("93%");
    expect(saFactorValue({ value: 35, unit: "delta_pct" }, fmt("fr"))).toBe("+35 %");
    expect(saFactorValue({ value: 2 }, fmt("fr"))).toBe("2");
    expect(saFactorValue({ value: "3 unités" }, fmt("fr"))).toBe("3 unités");
    expect(saFactorValue({}, fmt("fr"))).toBeNull();
  });
});

describe("modèle IA — texte libre gardé, repli sur les phrases du dictionnaire", () => {
  const cfg: LlmProviderConfig = { id: "ollama", label: "test", endpoint: "http://localhost", model: "modele-test", local: true };
  const entree = { incidents: [inc("A")], hospitals: [hop("H", { occ: 50 })], units: [], dashStats: null, now: NOW };

  it("la synthèse et les libellés du modèle restent des chaînes ; un champ manquant prend la phrase du moteur", async () => {
    reponseModele.texte = JSON.stringify({
      niveauGlobal: "vigilance",
      scoreGlobal: 52,
      synthese: "Vigilance : crue en cours dans le Souss.",
      facteursCritiques: [{ label: "Routes coupées", type: "blocage", impact: "haut", value: "3 axes" }],
      risquesProchaines: [{ horizon: "2h", type: "Montée des eaux", niveau: "eleve", probabilitePct: 70, zone: "Taroudant" }, { horizon: "6h" }],
    });
    const { data } = await computeSituationalAwarenessAI(entree, cfg);
    expect(data.fromAI).toBe(true);
    expect(data.synthese).toBe("Vigilance : crue en cours dans le Souss.");
    expect(data.facteursCritiques[0]).toMatchObject({ label: "Routes coupées", value: "3 axes" });
    expect(data.risquesProchaines[0]).toMatchObject({ type: "Montée des eaux", zone: "Taroudant" });
    expect(data.risquesProchaines[1]).toMatchObject({ type: { key: "risk_generic" }, zone: { key: "zone_national" } });
  });

  it("sans synthèse rédigée, celle du moteur de règles est gardée", async () => {
    reponseModele.texte = JSON.stringify({ niveauGlobal: "calme", scoreGlobal: 10 });
    const { data } = await computeSituationalAwarenessAI(entree, cfg);
    expect(estPhrase(data.synthese)).toBe(true);
  });

  it("réponse illisible : le résultat du moteur de règles, entièrement en phrases", async () => {
    reponseModele.texte = "désolé, pas de JSON";
    const { data } = await computeSituationalAwarenessAI(entree, cfg);
    expect(data.fromAI).toBe(false);
    for (const t of textesDuMoteur(data)) expect(estPhrase(t)).toBe(true);
  });
});
