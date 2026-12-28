import { describe, expect, it } from "vitest";
import { viewQuery } from "@/components/dashboards/useView";
import { recordHref } from "@/components/entites/useRecordParam";
import { needsMatrix, shelterRows } from "@/lib/dashboards/abris";
import { change, incidentMarks, occupancyOf, pick, readingAgo, sample, type Reading } from "@/lib/dashboards/history";
import { toIdentify } from "@/lib/morgue";
import { bodiesByIncident, identificationFunnel, medianIdentification, sampleCoverage } from "@/lib/dashboards/morgues";
import { fleetHealth, fleetMatrix, movementsByDay, stockCover } from "@/lib/dashboards/moyens";
import { fatigueBands, formableTeams, peopleMatrix, reliefWithin } from "@/lib/dashboards/personnel";
import { careRegions, fieldRows, pressurePoints, receivers } from "@/lib/dashboards/soins";
import { capacityAlerts, careChain, engagementFlows, levelOf, regionCapacity, tightestLink, type AlertInput } from "@/lib/dashboards/synthese";
import { capabilityCoverage, strengthByCorps, uncovered, weakest } from "@/lib/dashboards/unites";
import type { Shelter } from "@/lib/data/modules";
import type { StockMovement } from "@/lib/inventory";
import type { EngagementView, PersonCard, StockEntry, VehicleCard } from "@/lib/registres";
import type { City, FieldHospital, Hospital, MorgueSite, MortuaryRecord, Unit } from "@/lib/types";

const at = "2026-12-15T08:00:00.000Z";
const hopital = (over: Partial<Hospital>): Hospital =>
  ({ id: "H1", nom: "HM", ville: "Rabat", region: "Rabat-Salé-Kénitra", lits: 100, occ: 50, rea: 10, reaOcc: 4, staff: 200, amb: 4, heli: 0, x: 0, y: 0, ll: [0, 0], reportedAt: at, ...over }) as Hospital;
const unite = (over: Partial<Unit>): Unit =>
  ({ id: "U1", nom: "1er Groupement", ville: "Rabat", eff: 100, readiness: 90, dispo: "ready", capabilities: ["sar"], corps: "pc", ll: [-6.85, 33.97], ...over }) as Unit;
const abri = (over: Partial<Shelter>): Shelter =>
  ({ id: "AB-1", nom: "École", ville: "Asni", region: "Marrakech-Safi", capacity: 100, occupants: 50, staff: 4, supplies: "ok", needItems: [], ...over }) as unknown as Shelter;
const site = (over: Partial<MorgueSite>): MorgueSite => ({ id: "M1", nom: "IML", ville: "Rabat", region: "Rabat-Salé-Kénitra", capacity: 10, staff: 2, statut: "op", ...over }) as MorgueSite;
const corps = (id: string, over: Partial<MortuaryRecord> = {}): MortuaryRecord => ({ id, mid: "M1", reference: id, status: "unidentified", samples: [], admittedAt: at, updatedAt: at, ...over });
const personne = (over: Partial<PersonCard> = {}): PersonCard =>
  ({ id: "PE-1", holderKind: "hospital", holderId: "H1", holderName: "HM", holderCity: "Rabat", matricule: "M", grade: "", nom: "N", category: "medical", fonction: "Chirurgien", spec: "", skills: [], phone: "", status: "available", note: "", createdAt: at, updatedAt: at, engagement: null, ...over }) as PersonCard;
const vehicule = (over: Partial<VehicleCard> = {}): VehicleCard =>
  ({ id: "VH-1", holderKind: "unit", holderId: "U1", holderName: "1er Groupement", holderCity: "Rabat", plate: "1", kind: "ambulance", model: "", status: "available", note: "", createdAt: at, updatedAt: at, engagement: null, ...over }) as VehicleCard;
const engagement = (over: Partial<EngagementView> = {}): EngagementView =>
  ({ id: "AF-1", kind: "person", incidentId: "INC-1", incidentLabel: "INC-1 · Séisme", status: "open", holderKind: "unit", holderId: "U1", holderName: "1er Groupement", qty: 1, hours: 4, relief: false, incidentOpen: true, ...over }) as EngagementView;
const article = (over: Partial<StockEntry> = {}): StockEntry => ({ id: "EQ-1", desig: "Tente", cat: "Hébergement", cond: "ok", unitId: "U1", unitName: "1er Groupement", stock: 40, threshold: 20, engaged: 0, ...over }) as StockEntry;

const rien: AlertInput = { units: null, vehicles: null, hospitals: null, fields: null, shelters: null, morgues: null, records: null, engagements: null, people: null, stock: null };

describe("tableaux — la chaîne de prise en charge", () => {
  it("classe une charge sur les seuils de la section", () => {
    expect([74, 75, 91, 92].map(levelOf)).toEqual(["ok", "tight", "tight", "full"]);
  });

  it("ne montre que les maillons que le compte peut lire, dans l'ordre du parcours d'une victime", () => {
    expect(careChain(rien)).toEqual([]);
    const chain = careChain({
      ...rien,
      units: [unite({ eff: 300 }), unite({ id: "U2", eff: 100, dispo: "deployed" })],
      vehicles: [vehicule(), vehicule({ id: "VH-2", status: "maintenance" }), vehicule({ id: "VH-3", kind: "truck" })],
      hospitals: [hopital({ reserved: 5 } as Partial<Hospital>), hopital({ id: "H2", reportedAt: undefined })],
      shelters: [abri({ occupants: 95 })],
    });
    expect(chain.map((l) => [l.key, l.free, l.total, l.pct])).toEqual([
      ["rescue", 300, 400, 25],
      ["evac", 1, 2, 50],
      ["beds", 45, 100, 50],
      ["icu", 6, 10, 40],
      ["shelter", 5, 100, 95],
    ]);
    expect(tightestLink(chain)?.key).toBe("shelter");
    expect(tightestLink(chain.filter((l) => l.key !== "shelter"))).toBeNull();
  });

  it("un site fermé ou une morgue mobile repliée n'ajoute pas d'emplacements", () => {
    const morgues = [site({}), site({ id: "M2", statut: "closed" }), site({ id: "M3", kind: "mobile" })];
    const records = [corps("a"), corps("b", { status: "released" })];
    expect(careChain({ ...rien, morgues, records })).toMatchObject([{ key: "morgue", free: 9, total: 10 }]);
    expect(careChain({ ...rien, morgues })).toEqual([]);
  });
});

describe("tableaux — les points à traiter", () => {
  it("rien à traiter rend une liste vide, une donnée non lue ne lève rien", () => {
    expect(capacityAlerts(rien)).toEqual([]);
    expect(capacityAlerts({ ...rien, hospitals: [hopital({})], shelters: [abri({})], stock: [article()] })).toEqual([]);
  });

  it("met les points critiques d'abord et nomme ce qui est touché", () => {
    const out = capacityAlerts({
      ...rien,
      engagements: [engagement({ relief: true }), engagement({ id: "AF-2", kind: "vehicle", relief: true })],
      hospitals: [hopital({ nom: "Plein", occ: 95, reaOcc: 10 }), hopital({ id: "H2", nom: "Muet", reportedAt: undefined })],
      shelters: [abri({ nom: "Rupture", supplies: "critical" })],
      stock: [article({ desig: "Citerne", stock: 5 }), article({ id: "EQ-2", desig: "Groupe", stock: 12 }), article({ id: "EQ-3", threshold: 0, stock: 0 })],
    });
    expect(out.map((a) => [a.kind, a.severity, a.n])).toEqual([
      ["shelter_supplies", "crit", 1],
      ["hospitals_full", "crit", 1],
      ["icu_region", "crit", 1],
      ["stock_critical", "crit", 1],
      ["relief_due", "warn", 1],
      ["stock_low", "warn", 1],
    ]);
    expect(out[1]).toMatchObject({ names: ["Plein"] });
    expect(out[3]).toMatchObject({ names: ["Citerne"] });
  });

  it("le parc n'alerte qu'à partir d'un véhicule immobilisé sur cinq", () => {
    const parc = (down: number) => Array.from({ length: 10 }, (_, i) => vehicule({ id: `VH-${i}`, status: i < down ? "maintenance" : "available" }));
    expect(capacityAlerts({ ...rien, vehicles: parc(1) })).toEqual([]);
    expect(capacityAlerts({ ...rien, vehicles: parc(2) })).toEqual([{ kind: "fleet_down", severity: "warn", n: 2, total: 10 }]);
  });
});

describe("tableaux — par région, et les flux d'engagement", () => {
  it("une ligne par région, la plus chargée d'abord, et rien plutôt que zéro là où il n'y a pas de capacité", () => {
    const cities = [{ name: "Rabat", ll: [-6.85, 33.97], region: "Rabat-Salé-Kénitra" }] as unknown as City[];
    const rows = regionCapacity({ ...rien, units: [unite({ eff: 80 })], hospitals: [hopital({}), hopital({ id: "H2", region: "Souss-Massa", occ: 90 })], shelters: [abri({})] }, cities);
    expect(rows.map((r) => r.region)).toEqual(["Souss-Massa", "Rabat-Salé-Kénitra", "Marrakech-Safi"]);
    expect(rows[1]).toMatchObject({ bedsFree: 50, bedsPct: 50, icuPct: 40, places: null, bodies: null, ready: 80 });
    expect(rows[2]).toMatchObject({ bedsFree: null, bedsPct: null, places: 50, placesPct: 50, ready: null });
  });

  it("compte personnes et véhicules par entité et opération, jamais le matériel", () => {
    const { links, holders, incidents } = engagementFlows([engagement(), engagement({ id: "AF-2", kind: "vehicle" }), engagement({ id: "AF-3", kind: "stock", qty: 40 }), engagement({ id: "AF-4", holderKind: "hospital", holderId: "H1", holderName: "HM" })]);
    expect(links).toEqual([
      { from: "unit/U1", to: "INC-1", value: 2 },
      { from: "hospital/H1", to: "INC-1", value: 1 },
    ]);
    expect(holders.get("hospital/H1")).toBe("HM");
    expect(incidents.get("INC-1")).toBe("INC-1 · Séisme");
  });
});

describe("tableaux — Hospinet", () => {
  const reseau = [
    hopital({ id: "H1", nom: "A", occ: 96, reaOcc: 10 }),
    hopital({ id: "H2", nom: "B", occ: 40, reaOcc: 2 }),
    hopital({ id: "H3", nom: "C", occ: 60, rea: 0, reaOcc: 0 }),
    hopital({ id: "H4", nom: "D", region: "Souss-Massa", occ: 80, reaOcc: 5 }),
    hopital({ id: "H5", nom: "E", reportedAt: undefined }),
  ];

  it("ne place sur le nuage que les établissements déclarés qui ont une réanimation", () => {
    expect(pressurePoints(reseau).map((p) => [p.hospital.nom, p.beds, p.icu])).toEqual([["A", 96, 100], ["D", 80, 50], ["B", 40, 20]]);
  });

  it("n'oriente que vers un établissement non saturé qui a un lit et une réanimation libres", () => {
    expect(receivers(reseau).map((h) => h.nom)).toEqual(["B", "D"]);
    expect(receivers(reseau, 1)).toHaveLength(1);
  });

  it("résume chaque région, la plus chargée d'abord, sans compter comme vides ceux qui n'ont rien déclaré", () => {
    const [souss, rabat] = careRegions(reseau, "Sans région");
    expect(souss).toMatchObject({ region: "Souss-Massa", occupancy: 80, tight: 1 });
    expect(rabat).toMatchObject({ declared: 3, hospitals: 4, beds: 300, occupancy: 65, icu: 20, icuFree: 8, icuOccupancy: 60, saturated: 1 });
    expect(careRegions([hopital({ region: undefined, reportedAt: undefined })], "Sans région")).toMatchObject([{ region: "Sans région", occupancy: null, icuOccupancy: null }]);
  });

  it("les hôpitaux de campagne, le plus plein d'abord", () => {
    const camps = [{ id: "F1", nom: "A", cap: 50, occ: 10 }, { id: "F2", nom: "B", cap: 50, occ: 60 }] as unknown as FieldHospital[];
    expect(fieldRows(camps).map((r) => [r.field.id, r.pct, r.free])).toEqual([["F2", 120, 0], ["F1", 20, 40]]);
  });
});

describe("tableaux — Opsnet", () => {
  const unites = [
    unite({ id: "U1", capabilities: ["sar", "medical"] }),
    unite({ id: "U2", corps: "far", dispo: "deployed", eff: 300, readiness: 20, capabilities: ["sar", "nrbc"] }),
    unite({ id: "U3", corps: "far", dispo: "standby", eff: 50, readiness: 55, capabilities: [] }),
  ];

  it("met en tête les aptitudes qu'aucune unité prête ne tient", () => {
    const { rows, corps: cols } = capabilityCoverage(unites);
    expect(rows.map((r) => [r.capability, r.ready, r.units])).toEqual([["nrbc", 0, 1], ["medical", 1, 1], ["sar", 1, 2]]);
    expect(rows[2].byCorps).toMatchObject({ far: { units: 1, ready: 0 }, pc: { units: 1, ready: 1 } });
    expect(rows[2].strength).toBe(100);
    expect(cols).toEqual(expect.arrayContaining(["far", "pc"]));
    expect(uncovered(rows)).toEqual(["nrbc"]);
  });

  it("répartit l'effectif de chaque corps, et classe les moins préparées parmi les engageables", () => {
    expect(strengthByCorps(unites).find((c) => c.corps === "far")).toMatchObject({ units: 2, strength: { ready: 0, standby: 50, deployed: 300 } });
    expect(weakest(unites).map((u) => u.id)).toEqual(["U3", "U1"]);
  });
});

describe("tableaux — Abris", () => {
  const abris = [abri({ id: "A", nom: "A", occupants: 90, needItems: ["eau"] }), abri({ id: "B", nom: "B", occupants: 10, supplies: "critical", needItems: ["eau", "chauffage"] }), abri({ id: "C", nom: "C" })];

  it("la rupture passe avant le plus plein", () => {
    expect(shelterRows(abris).map((r) => r.shelter.id)).toEqual(["B", "A", "C"]);
  });

  it("croise les abris et leurs besoins ; un abri sans besoin et un besoin sans abri n'y sont pas", () => {
    const m = needsMatrix(abris);
    expect(m.rows.map((r) => r.shelter.id)).toEqual(["B", "A"]);
    expect(m.columns).toEqual([
      { need: "eau", shelters: 2, people: 100 },
      { need: "chauffage", shelters: 1, people: 10 },
    ]);
    expect(needsMatrix([abri({})])).toEqual({ columns: [], rows: [] });
  });
});

describe("tableaux — Morgues", () => {
  const fiches = [
    corps("a"),
    corps("b", { status: "in_progress", samples: ["dna"], incidentId: "INC-1" }),
    corps("c", { status: "identified", identifiedAt: "2026-12-15T18:00:00.000Z", incidentId: "INC-1" }),
    corps("d", { status: "released", identifiedAt: "2026-12-16T08:00:00.000Z", incidentId: "INC-1" }),
  ];

  it("compte à chaque étape ceux qui l'ont atteinte, et ceux qui y attendent", () => {
    expect(identificationFunnel(fiches).map((s) => [s.reached, s.pct, s.waiting])).toEqual([[4, 100, 1], [3, 75, 1], [2, 50, 1], [1, 25, 1]]);
    expect(identificationFunnel([])[0]).toMatchObject({ reached: 0, pct: 0 });
  });

  it("les prélèvements se comptent sur les corps à identifier, le délai sur les identifiés", () => {
    // Le bandeau et les cartes comptent avec la même règle que ces panneaux.
    expect(fiches.filter(toIdentify)).toHaveLength(2);
    expect(sampleCoverage(fiches)).toEqual({ open: 2, bySample: { fingerprint: 0, dental: 0, dna: 1 }, none: 1 });
    expect(medianIdentification(fiches)).toEqual({ hours: 17, cases: 2 });
    expect(medianIdentification([corps("a")])).toBeNull();
  });

  it("les corps présents par incident, ceux d'aucun incident en dernier, sans les restitués", () => {
    expect(bodiesByIncident(fiches)).toEqual([
      { incidentId: "INC-1", present: 2, open: 1 },
      { incidentId: "", present: 1, open: 1 },
    ]);
  });
});

describe("tableaux — Personnel", () => {
  it("dit combien d'équipes on peut former et le métier qui les borne", () => {
    const gens = [personne(), personne({ id: "PE-2" }), personne({ id: "PE-3", fonction: "Anesthésiste-réanimateur" }), personne({ id: "PE-4", category: "paramedical", fonction: "Infirmier de bloc" }), personne({ id: "PE-5", category: "paramedical", fonction: "Infirmier de bloc", status: "rest" })];
    const [chirurgie, projetable] = formableTeams(gens, [vehicule()]);
    expect(chirurgie).toMatchObject({ key: "surgical", teams: 1, roles: [{ role: "surgeon", free: 2 }, { role: "anesthesia", free: 1 }, { role: "bloc", free: 1 }] });
    expect(projetable.key).toBe("projectable");
    expect(formableTeams(gens, null).map((t) => t.key)).toEqual(["surgical", "dvi"]);
  });

  it("croise les métiers et les entités : libres sur inscrits", () => {
    const m = peopleMatrix([personne(), personne({ id: "PE-2", status: "rest" }), personne({ id: "PE-3", holderKind: "unit" })], ["medical", "rescue"]);
    expect(m).toHaveLength(1);
    expect(m[0].all).toEqual({ free: 2, total: 3 });
    expect(m[0].cells).toMatchObject({ hospital: { free: 1, total: 2 }, unit: { free: 1, total: 1 }, shelter: { free: 0, total: 0 } });
  });

  it("range les engagements en tranches calées sur la relève, sans les véhicules", () => {
    const open = [0, 3.9, 4, 11.9, 12, 30].map((hours, i) => engagement({ id: `AF-${i}`, hours }));
    const bands = fatigueBands([...open, engagement({ id: "V", kind: "vehicle", hours: 30 })], 12);
    expect(bands.map((b) => [b.from, b.to, b.people, b.due])).toEqual([[0, 4, 2, false], [4, 8, 1, false], [8, 12, 1, false], [12, undefined, 2, true]]);
    expect(reliefWithin(open, 12, 4)).toBe(3);
  });
});

describe("tableaux — Moyens", () => {
  it("la disponibilité technique ne retire que les véhicules immobilisés", () => {
    const parc = [vehicule(), vehicule({ id: "2", status: "engaged" }), vehicule({ id: "3", status: "maintenance" }), vehicule({ id: "4", status: "out_of_service", kind: "truck" })];
    expect(fleetHealth(parc)).toEqual({ total: 4, running: 2, free: 1, rate: 50 });
    expect(fleetHealth([]).rate).toBeNull();
    expect(fleetMatrix(parc, ["ambulance", "truck", "boat"]).map((r) => [r.kind, r.free, r.total])).toEqual([["ambulance", 1, 3], ["truck", 0, 1]]);
  });

  it("rapporte chaque article à son seuil, le plus démuni d'abord", () => {
    const out = stockCover([article(), article({ id: "2", stock: 5 }), article({ id: "3", threshold: 0 })]);
    expect(out.map((r) => [r.entry.id, r.cover, r.missing])).toEqual([["2", 25, 15], ["EQ-1", 200, 0]]);
  });

  it("compte les mouvements par jour du poste, jours vides compris", () => {
    const now = new Date(2026, 11, 15, 14, 0);
    const mvt = (d: Date, type: StockMovement["type"]) => ({ id: "MV", type, at: d.toISOString() }) as StockMovement;
    const days = movementsByDay([mvt(new Date(2026, 11, 15, 0, 5), "in"), mvt(new Date(2026, 11, 14, 23, 55), "out"), mvt(new Date(2026, 11, 1), "out")], now, 3);
    expect(days.map((d) => d.total)).toEqual([0, 1, 1]);
    expect(days[2].counts).toEqual({ in: 1, out: 0, transfer: 0, adjust: 0 });
    expect(days[2].day).toBe(new Date(2026, 11, 15).getTime());
  });
});

describe("tableaux — l'historique", () => {
  const debut = Date.parse(at);
  const releve = (h: number, used: number | null) => ({ at: new Date(debut + h * 3_600_000).toISOString(), ...(used === null ? {} : { beds: { total: 100, used } }) }) as unknown as Reading;
  const lits = (r: Reading) => (r as unknown as { beds?: { used: number } }).beds?.used;

  it("une donnée absente reste absente, une capacité sans place n'a pas de taux", () => {
    expect(pick([releve(0, 10), releve(1, null)], lits)).toEqual([10, null]);
    expect(occupancyOf({ total: 0, used: 0 })).toBeNull();
    expect(occupancyOf(undefined)).toBeNull();
    expect(occupancyOf({ total: 200, used: 50 })).toBe(25);
  });

  it("l'écart sur 24 h se tait quand les relevés ne remontent pas assez loin", () => {
    const jour = Array.from({ length: 49 }, (_, i) => releve(i, i));
    expect(change(jour, 24, lits)).toBe(24);
    expect(readingAgo(jour.slice(-6), 24)).toBeNull();
    expect(change([releve(0, 5)], 24, lits)).toBeNull();
  });

  it("un tableau garde le premier et le dernier relevé", () => {
    expect(sample([1, 2, 3], 5)).toEqual([1, 2, 3]);
    const s = sample(Array.from({ length: 100 }, (_, i) => i), 5);
    expect([s[0], s[4], s.length]).toEqual([0, 99, 5]);
  });

  it("repère les incidents déclarés dans la période, dans l'ordre du temps", () => {
    const marks = incidentMarks([{ titre: "Crue", createdAt: "2026-12-16T00:00:00.000Z" }, { titre: "Séisme", createdAt: at }, { titre: "Ancien", createdAt: "2026-01-01T00:00:00.000Z" }, { titre: "Sans date", createdAt: undefined }], debut);
    expect(marks.map((m) => m.label)).toEqual(["Séisme", "Crue"]);
  });
});

describe("tableaux — les adresses", () => {
  it("un onglet s'écrit dans l'adresse sans perdre le reste ; le premier n'y est pas", () => {
    expect(viewQuery("?lieu=AB-1", "reseau")).toBe("?lieu=AB-1&vue=reseau");
    expect(viewQuery("?vue=reseau", null)).toBe("");
    expect(viewQuery("?vue=reseau&q=x", "suivi", { q: null })).toBe("?vue=suivi");
  });

  it("ouvrir puis fermer une fiche ramène à l'onglet d'où l'on vient", () => {
    expect(recordHref("/capacite/abris", "?vue=reseau&q=x", "abri", "AB-1")).toBe("/capacite/abris?abri=AB-1&vue=reseau");
    expect(recordHref("/capacite/abris", "?abri=AB-1&vue=reseau", "abri", null)).toBe("/capacite/abris?vue=reseau");
    expect(recordHref("/capacite/abris", "", "abri", null)).toBe("/capacite/abris");
  });
});
