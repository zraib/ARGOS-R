// ============================================================================
// IRIS — Copilot · Les chiffres du Copilot sont ceux des écrans
//
//   - lits libres = armés − occupés − réservés, établissement par
//     établissement : jamais recalculés depuis un taux arrondi ;
//   - incidents en cours et critiques : comptés par le serveur sur les seuls
//     incidents actifs, et donnés tels quels au modèle ;
//   - une liste raccourcie n'est jamais annoncée au modèle comme un total ;
//   - établissements par niveau d'occupation : des nombres, nommés comme tels ;
//   - unités disponibles, en alerte, déployées : le statut tenu par le serveur,
//     avec le même compte que le tableau ORSEC ;
//   - alerte de stock : sous le seuil, pas au seuil, comme dans Moyens.
// ============================================================================

import { runLayer1, type CopilotData } from "@/modules/assistant/copilot";
import type { EquipItem, Hospital, Incident, Unit } from "@/modules/assistant/copilot/sources";

const incident = (id: string, over: Partial<Incident> = {}): Incident =>
  ({ id, type: "flood", titre: `Crue ${id}`, region: "Souss-Massa", sev: "medium", st: "prog", time: "2026-12-15T08:00:00Z", ll: [-9.6, 30.4], x: 0, y: 0, ...over }) as Incident;

const hopital = (id: string, over: Partial<Hospital> = {}): Hospital =>
  ({ id, nom: id, ville: "Rabat", kind: "mil", lits: 200, occ: 0, rea: 20, reaOcc: 0, staff: 0, amb: 0, heli: 0, x: 0, y: 0, ll: [-6.84, 34.02], reportedAt: "2026-12-15T08:00:00Z", ...over }) as Hospital;

const unite = (id: string, dispo: Unit["dispo"]): Unit =>
  ({ id, nom: id, ville: "Rabat", cmdt: "", eff: 100, dispo, readiness: 80, x: 0, y: 0, ll: [-6.84, 34.02] }) as Unit;

const article = (id: string, stock: number, threshold: number, cond: EquipItem["cond"] = "ok"): EquipItem =>
  ({ id, desig: id, cat: "Soutien", unit: "Dépôt", stock, threshold, cond }) as EquipItem;

const data = (over: Partial<CopilotData> = {}): CopilotData => ({
  incidents: [], units: [], hospitals: [], shelters: [], movements: [], equipment: [], quakes: [],
  dashStats: null, alertLevel: 2, orsecBoard: null, riskPredictions: [], analytics: null, ...over,
});

const ask = (question: string, d: CopilotData) => runLayer1({ question, turns: [], lang: "fr" }, d);
const versLeModele = (run: ReturnType<typeof ask>) => run.messages[run.messages.length - 1].content;

describe("lits libres", () => {
  // 512 / 650 = 78,8 %, arrondi à 79 % : 136 lits libres par le taux, 138 en vrai.
  // 101 / 300 = 33,7 %, arrondi à 34 % : 198 par le taux, 199 en vrai.
  // Réanimation, 71 / 130 = 54,6 %, arrondi à 55 % : 58 par le taux, 59 en vrai.
  const hospitals = [
    hopital("H1", { lits: 650, occ: 512, rea: 48, reaOcc: 39 }),
    hopital("H2", { lits: 300, occ: 101, rea: 130, reaOcc: 71 }),
  ];

  it("le total est la somme des lits déclarés libres, pas celle des taux arrondis", () => {
    const run = ask("état des hôpitaux", data({ hospitals }));
    expect(run.answer.intent).toBe("hospitals_status");
    expect(run.answer.text).toContain("**337 lits disponibles déclarés**"); // 138 + 199
    expect(run.answer.text).toContain("REA libres **68**"); // 9 + 59
  });

  it("le modèle reçoit le même chiffre pour chaque établissement", () => {
    const message = versLeModele(ask("état des hôpitaux", data({ hospitals })));
    expect(message).toContain('"lits_disponibles":138');
    expect(message).toContain('"lits_disponibles":199');
  });

  it("la situation d'ensemble donne au modèle les totaux de lits libres", () => {
    const message = versLeModele(ask("xyzzy plugh", data({ hospitals: [...hospitals, hopital("H3", { reportedAt: undefined })] })));
    expect(message).toContain('"lits_disponibles_total":337,"lits_rea_disponibles_total":68');
  });

  it("les lits réservés par une évacuation ne sont plus libres, comme dans Hospinet", () => {
    const run = ask("état des hôpitaux", data({ hospitals: [hopital("H1", { lits: 100, occ: 60, reserved: 5 })] }));
    expect(run.answer.text).toContain("**35 lits disponibles déclarés**");
  });
});

describe("incidents en cours et critiques", () => {
  // 8 incidents : 7 en cours dont 2 critiques ; le critique clôturé ne compte pas.
  const incidents = [
    incident("INC-1", { sev: "high" }),
    incident("INC-2", { sev: "high", st: "open" }),
    incident("INC-3", { sev: "high", st: "closed" }),
    ...["4", "5", "6", "7", "8"].map((n) => incident(`INC-${n}`)),
  ];

  it("la vue globale ne compte pas un incident clôturé", () => {
    const run = ask("vue globale", data({ incidents }));
    expect(run.answer.intent).toBe("global_overview");
    expect(run.answer.text).toContain("INCIDENTS · 7 actifs");
    expect(run.answer.text).toContain("2 sévérité HIGH");
  });

  it("le modèle reçoit le nombre d'incidents critiques, compté par le serveur", () => {
    expect(versLeModele(ask("xyzzy plugh", data({ incidents })))).toContain('"critiques_en_cours":2');
  });

  it("et leur nombre dans chaque région, zéro compris, pour ne pas avoir à le répartir", () => {
    const deuxRegions = [...incidents, incident("INC-9", { region: "Oriental" })];
    const message = versLeModele(ask("xyzzy plugh", data({ incidents: deuxRegions })));
    expect(message).toContain('{"nom":"Souss-Massa","count":7,"critiques":2}');
    expect(message).toContain('{"nom":"Oriental","count":1,"critiques":0}');
  });

  it("une liste raccourcie n'est pas annoncée comme un total", () => {
    const message = versLeModele(ask("xyzzy plugh", data({ incidents })));
    expect(message).toContain("INC-6");
    expect(message).not.toContain("INC-8"); // six lignes au plus : ce n'est pas tout
    expect(message).not.toMatch(/\d+ incidents au total/);
  });
});

describe("établissements par niveau d'occupation", () => {
  const hospitals = [
    hopital("H1", { occ: 100 }), // 50 %
    hopital("H2", { occ: 160 }), // 80 %
    hopital("H3", { occ: 170 }), // 85 %
    hopital("H4", { occ: 190 }), // 95 %
    hopital("H5", { reportedAt: undefined }),
  ];

  it("le modèle reçoit des nombres d'établissements, jamais nommés comme des pourcentages", () => {
    const message = versLeModele(ask("xyzzy plugh", data({ hospitals })));
    expect(message).toContain('"nombre_etablissements_par_occupation":{"confortables":1,"en_tension":2,"satures":1,"non_renseignes":1');
    expect(message).not.toMatch(/"(confortables|en_tension|satures)_pct/);
  });
});

describe("statut des unités", () => {
  const units = [unite("U1", "ready"), unite("U2", "standby"), unite("U3", "deployed"), unite("U4", "deployed")];

  it("une unité en alerte n'est pas comptée disponible, comme au tableau ORSEC", () => {
    const message = versLeModele(ask("xyzzy plugh", data({ units })));
    expect(message).toContain('"disponibles":1,"en_alerte":1,"deployees_ou_engagees":2');
    expect(message).toContain('"unites_engagees":2,"unites_disponibles":1');
  });
});

describe("alertes de stock", () => {
  const equipment = [article("E1", 4, 5), article("E2", 5, 5), article("E3", 9, 5, "oos"), article("E4", 9, 5)];

  it("un article au seuil exact n'est pas en alerte", () => {
    const message = versLeModele(ask("xyzzy plugh", data({ equipment })));
    expect(message).toContain('"references_en_rupture_ou_hs":2'); // E1 et E3
    expect(ask("situation globale", data({ equipment })).answer.text).toContain("Équipements sous seuil / HS : 2");
  });
});
