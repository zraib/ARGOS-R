// ============================================================================
// IRIS — règles du triage de masse (domaine pur)
// ============================================================================

import {
  TRIAGE_LIMITS,
  TriageNotFoundError,
  TriageStateError,
  TriageValidationError,
  answerBed,
  askBed,
  cancelBed,
  changePoint,
  emptyTriageState,
  moveVictim,
  movesOf,
  occupiedBeds,
  openPoint,
  recordVictim,
  removePoint,
  removeVictim,
  reservedBeds,
  restoreTriageState,
  retriageVictim,
  type AskedSite,
  type TriageState,
} from "@/modules/triage/domain/triage";

const bennani = { username: "m.bennani", name: "Méd. Cne. H. Bennani" };
const chraibi = { username: "r.chraibi", name: "Adj. R. Chraibi" };
const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();

/** Personne n'y répond dans IRIS : le lit se réserve tout de suite. */
const AVICENNE: AskedSite = { kind: "hospital", id: "H4", nom: "HM Avicenne", free: 4, answers: false };
/** Son directeur répond aux demandes. */
const YOUSSEF: AskedSite = { kind: "hospital", id: "H2", nom: "HM Moulay Youssef", free: 2, answers: true };
const HMC: AskedSite = { kind: "field_hospital", id: "FH-1", nom: "HMC Amizmiz", free: 3, answers: true };

/** Un point ouvert, TP-1. */
function avecPoint(): TriageState {
  return openPoint(emptyTriageState(), { name: "  PMA   Amizmiz ", incidentId: "INC-1" }, bennani, at(0), "TP-1");
}

/** Une victime en route vers un lit réservé à l'hôpital Avicenne. */
const enRoute = (s: TriageState) => moveVictim(askBed(s, "TV-1", AVICENNE, chraibi, at(4)), "TV-1", "depart", undefined, chraibi, at(5));

/** Un point ouvert et une victime rouge sur site, TV-1. */
function avecVictime(color = "red"): TriageState {
  return recordVictim(avecPoint(), { tag: " T-1042 ", color, pointId: "TP-1" }, bennani, at(1), "TV-1");
}

describe("Triage — points de tri", () => {
  it("ouvre un point au nom nettoyé, à l'heure du serveur et au nom du compte", () => {
    expect(avecPoint().points).toEqual([
      { id: "TP-1", name: "PMA Amizmiz", open: true, incidentId: "INC-1", createdAt: at(0), by: "m.bennani", byName: "Méd. Cne. H. Bennani", updatedAt: at(0) },
    ]);
  });

  it("refuse un nom vide, trop long, ou déjà porté par un point ouvert (casse ignorée)", () => {
    expect(() => openPoint(emptyTriageState(), { name: "  ", incidentId: "INC-1" }, bennani, at(0), "TP-1")).toThrow(TriageValidationError);
    expect(() => openPoint(emptyTriageState(), { name: "x".repeat(TRIAGE_LIMITS.nameChars + 1), incidentId: "INC-1" }, bennani, at(0), "TP-1")).toThrow(TriageValidationError);
    expect(() => openPoint(avecPoint(), { name: "pma amizmiz", incidentId: "INC-1" }, bennani, at(1), "TP-2")).toThrow(TriageStateError);
    // Fermé, le nom se reprend.
    const fermé = changePoint(avecPoint(), "TP-1", { open: false }, at(1));
    expect(openPoint(fermé, { name: "PMA Amizmiz", incidentId: "INC-1" }, bennani, at(2), "TP-2").points).toHaveLength(2);
  });

  it("un point sert un incident, ou l'entrée d'un hôpital de campagne", () => {
    expect(() => openPoint(emptyTriageState(), { name: "PMA" }, bennani, at(0), "TP-1")).toThrow(/ce que sert le point/);
    expect(openPoint(emptyTriageState(), { name: "Entrée", fieldHospitalId: "FH-1" }, bennani, at(0), "TP-1").points[0]).toMatchObject({ fieldHospitalId: "FH-1" });
  });

  it("renomme, ferme et rouvre ; un changement nul rend le même état", () => {
    const s = avecPoint();
    expect(changePoint(s, "TP-1", { name: "PMA Amizmiz" }, at(5))).toBe(s);
    expect(changePoint(s, "TP-1", {}, at(5))).toBe(s);
    const renommé = changePoint(s, "TP-1", { name: "PMA Amizmiz — stade" }, at(5));
    expect(renommé.points[0]).toMatchObject({ name: "PMA Amizmiz — stade", open: true, updatedAt: at(5) });
    const fermé = changePoint(renommé, "TP-1", { open: false }, at(6));
    expect(fermé.points[0].open).toBe(false);
    expect(changePoint(fermé, "TP-1", { open: true }, at(7)).points[0].open).toBe(true);
    expect(() => changePoint(s, "TP-9", { open: false }, at(5))).toThrow(TriageNotFoundError);
  });

  it("ne rouvre pas un point si un autre point ouvert a pris son nom", () => {
    let s = changePoint(avecPoint(), "TP-1", { open: false }, at(1));
    s = openPoint(s, { name: "PMA Amizmiz", incidentId: "INC-1" }, bennani, at(2), "TP-2");
    expect(() => changePoint(s, "TP-1", { open: true }, at(3))).toThrow(TriageStateError);
  });

  it("un point se retire seulement s'il n'a aucune fiche", () => {
    expect(removePoint(avecPoint(), "TP-1").points).toEqual([]);
    expect(() => removePoint(avecVictime(), "TP-1")).toThrow(TriageStateError);
    expect(() => removePoint(avecPoint(), "TP-9")).toThrow(TriageNotFoundError);
  });
});

describe("Triage — enregistrer une victime", () => {
  it("crée la fiche sur site, sans destination, avec l'enregistrement dans l'historique", () => {
    const v = avecVictime().victims[0];
    expect(v).toEqual({
      id: "TV-1",
      tag: "T-1042",
      color: "red",
      pointId: "TP-1",
      stage: "site",
      destination: "",
      note: "",
      triagedAt: at(1),
      updatedAt: at(1),
      history: [{ kind: "tagged", at: at(1), by: "m.bennani", byName: "Méd. Cne. H. Bennani", color: "red" }],
    });
  });

  it("une étiquette ne s'enregistre qu'une fois, quelle que soit la casse", () => {
    expect(() => recordVictim(avecVictime(), { tag: "t-1042", color: "green", pointId: "TP-1" }, bennani, at(2), "TV-2")).toThrow(
      /T-1042 est déjà enregistrée \(TV-1\)/,
    );
  });

  it("refuse une étiquette vide ou trop longue, une catégorie inconnue, un point inconnu ou fermé", () => {
    const s = avecPoint();
    const essai = (over: object) => () => recordVictim(s, { tag: "T-1", color: "red", pointId: "TP-1", ...over }, bennani, at(2), "TV-1");
    expect(essai({ tag: " " })).toThrow(TriageValidationError);
    expect(essai({ tag: "T".repeat(TRIAGE_LIMITS.tagChars + 1) })).toThrow(TriageValidationError);
    expect(essai({ color: "blue" })).toThrow(TriageValidationError);
    expect(essai({ note: "x".repeat(TRIAGE_LIMITS.noteChars + 1) })).toThrow(TriageValidationError);
    expect(essai({ pointId: "TP-9" })).toThrow(TriageNotFoundError);
    const fermé = changePoint(s, "TP-1", { open: false }, at(1));
    expect(() => recordVictim(fermé, { tag: "T-1", color: "red", pointId: "TP-1" }, bennani, at(2), "TV-1")).toThrow(TriageStateError);
  });
});

describe("Triage — nouveau tri", () => {
  it("change la catégorie, garde l'observation si elle n'est pas donnée, et l'inscrit", () => {
    let s = recordVictim(avecPoint(), { tag: "T-1", color: "yellow", pointId: "TP-1", note: "Fracture avant-bras." }, bennani, at(1), "TV-1");
    s = retriageVictim(s, "TV-1", { color: "red" }, bennani, at(10));
    expect(s.victims[0]).toMatchObject({ color: "red", note: "Fracture avant-bras.", updatedAt: at(10) });
    expect(s.victims[0].history.at(-1)).toEqual({ kind: "retriaged", at: at(10), by: "m.bennani", byName: "Méd. Cne. H. Bennani", color: "red" });
    // La même catégorie se confirme : le geste dit quand la victime a été revue.
    s = retriageVictim(s, "TV-1", { color: "red", note: "" }, bennani, at(20));
    expect(s.victims[0]).toMatchObject({ color: "red", note: "", updatedAt: at(20) });
    expect(s.victims[0].history).toHaveLength(3);
  });

  it("se fait sur site ou en évacuation, pas une fois admise ou laissée libre", () => {
    let s = retriageVictim(enRoute(avecVictime()), "TV-1", { color: "yellow" }, bennani, at(6));
    expect(s.victims[0].color).toBe("yellow");
    // Un décès en route se constate une fois la victime ramenée au point.
    expect(() => retriageVictim(s, "TV-1", { color: "black" }, bennani, at(7))).toThrow(TriageStateError);
    s = moveVictim(s, "TV-1", "arrive", undefined, chraibi, at(8));
    expect(() => retriageVictim(s, "TV-1", { color: "red" }, bennani, at(9))).toThrow(/admise/);
    const libre = moveVictim(avecVictime("green"), "TV-1", "release", undefined, bennani, at(5));
    expect(() => retriageVictim(libre, "TV-1", { color: "green" }, bennani, at(6))).toThrow(/laissée libre/);
    expect(() => retriageVictim(avecVictime(), "TV-9", { color: "red" }, bennani, at(6))).toThrow(TriageNotFoundError);
  });

  it("un décès rend le lit réservé", () => {
    const s = retriageVictim(askBed(avecVictime(), "TV-1", AVICENNE, chraibi, at(4)), "TV-1", { color: "black" }, bennani, at(5));
    expect(s.victims[0]).not.toHaveProperty("bed");
    expect(s.victims[0].history.at(-1)).toMatchObject({ kind: "bed_cancelled", destination: "HM Avicenne" });
    expect(reservedBeds(s).size).toBe(0);
  });
});

describe("Triage — le lit avant le départ (réponse 68)", () => {
  it("personne ne part sans lit réservé", () => {
    const s = avecVictime();
    expect(movesOf(s.victims[0], false)).toEqual(["release"]);
    expect(() => moveVictim(s, "TV-1", "depart", undefined, chraibi, at(5))).toThrow(/sans lit/);
    const demandé = askBed(s, "TV-1", YOUSSEF, chraibi, at(5));
    expect(demandé.victims[0].bed).toMatchObject({ id: "H2", state: "asked", by: "r.chraibi" });
    expect(reservedBeds(demandé).size).toBe(0);
    expect(() => moveVictim(demandé, "TV-1", "depart", undefined, chraibi, at(6))).toThrow(/HM Moulay Youssef n'a pas encore réservé/);
  });

  it("l'établissement réserve : le lit compte, la victime part, arrive et l'occupe", () => {
    let s = answerBed(askBed(avecVictime(), "TV-1", YOUSSEF, chraibi, at(5)), "TV-1", YOUSSEF, { accept: true }, bennani, at(6));
    expect(s.victims[0].bed).toMatchObject({ state: "reserved", answeredAt: at(6), answeredByName: bennani.name });
    expect([...reservedBeds(s)]).toEqual([["hospital:H2", 1]]);
    s = moveVictim(s, "TV-1", "depart", undefined, chraibi, at(7));
    expect(s.victims[0]).toMatchObject({ stage: "evacuating", destination: "HM Moulay Youssef" });
    s = moveVictim(s, "TV-1", "arrive", undefined, chraibi, at(30));
    expect(s.victims[0]).toMatchObject({ stage: "hospital", destination: "HM Moulay Youssef", admitted: { kind: "hospital", id: "H2" } });
    expect(s.victims[0]).not.toHaveProperty("bed");
    expect([...reservedBeds(s)]).toEqual([]);
    expect([...occupiedBeds(s)]).toEqual([["hospital:H2", 1]]);
    expect(movesOf(s.victims[0], false)).toEqual([]);
  });

  it("un refus dit pourquoi, reste sur la fiche, et laisse demander ailleurs", () => {
    const demandé = askBed(avecVictime(), "TV-1", YOUSSEF, chraibi, at(5));
    expect(() => answerBed(demandé, "TV-1", YOUSSEF, { accept: false, reason: " " }, bennani, at(6))).toThrow(TriageValidationError);
    const refusé = answerBed(demandé, "TV-1", YOUSSEF, { accept: false, reason: "Bloc saturé." }, bennani, at(6));
    expect(refusé.victims[0]).not.toHaveProperty("bed");
    expect(refusé.victims[0].refusals).toEqual([{ kind: "hospital", id: "H2", nom: "HM Moulay Youssef", reason: "Bloc saturé.", at: at(6), byName: bennani.name }]);
    expect(() => answerBed(refusé, "TV-1", YOUSSEF, { accept: true }, bennani, at(7))).toThrow(/n'attend plus/);
    expect(askBed(refusé, "TV-1", AVICENNE, chraibi, at(8)).victims[0].bed).toMatchObject({ id: "H4", state: "reserved" });
  });

  it("une demande sans réponse se remplace ; un lit plein ne se demande ni ne s'accepte", () => {
    const demandé = askBed(avecVictime(), "TV-1", YOUSSEF, chraibi, at(5));
    expect(() => askBed(demandé, "TV-1", YOUSSEF, chraibi, at(6))).toThrow(/déjà demandé/);
    expect(() => askBed(demandé, "TV-1", { ...AVICENNE, free: 0 }, chraibi, at(6))).toThrow(/Plus de lit libre/);
    expect(() => answerBed(demandé, "TV-1", { ...YOUSSEF, free: 0 }, { accept: true }, bennani, at(6))).toThrow(/Plus de lit libre/);
    const ailleurs = askBed(demandé, "TV-1", AVICENNE, chraibi, at(20));
    expect(ailleurs.victims[0].bed?.id).toBe("H4");
    expect(cancelBed(ailleurs, "TV-1", chraibi, at(21)).victims[0]).not.toHaveProperty("bed");
  });

  it("en route, l'établissement prévu ferme : on demande ailleurs sans revenir au point", () => {
    const s = askBed(enRoute(avecVictime()), "TV-1", YOUSSEF, chraibi, at(9));
    expect(s.victims[0]).toMatchObject({ stage: "evacuating", destination: "", bed: { id: "H2", state: "asked" } });
    // Sans lit, elle n'arrive nulle part ; elle peut revenir.
    expect(movesOf(s.victims[0], false)).toEqual(["return"]);
    const accepté = answerBed(s, "TV-1", YOUSSEF, { accept: true }, bennani, at(10));
    expect(accepté.victims[0].destination).toBe("HM Moulay Youssef");
    expect(() => cancelBed(accepté, "TV-1", chraibi, at(11))).toThrow(/en route/);
  });

  it("le retour rend le lit et ramène au point", () => {
    const s = moveVictim(enRoute(avecVictime()), "TV-1", "return", undefined, chraibi, at(6));
    expect(s.victims[0]).toMatchObject({ stage: "site", destination: "" });
    expect(s.victims[0]).not.toHaveProperty("bed");
    expect(s.victims[0].history.at(-1)).not.toHaveProperty("destination");
    expect(reservedBeds(s).size).toBe(0);
  });

  it("à l'entrée d'un hôpital de campagne : admise sur place, puis repartie vers un autre établissement", () => {
    const s = avecVictime();
    expect(movesOf(s.victims[0], true)).toEqual(["admit", "release"]);
    expect(() => moveVictim(s, "TV-1", "admit", undefined, bennani, at(5))).toThrow(TriageStateError);
    expect(() => moveVictim(s, "TV-1", "admit", { ...HMC, free: 0 }, bennani, at(5))).toThrow(/Plus de lit libre/);
    let soignée = moveVictim(s, "TV-1", "admit", HMC, bennani, at(5));
    expect(soignée.victims[0]).toMatchObject({ stage: "hospital", admitted: { id: "FH-1" } });
    // Elle peut y être revue, et y rester ; on ne lui redemande pas un lit là où elle est.
    expect(() => askBed(soignée, "TV-1", HMC, bennani, at(6))).toThrow(/y est déjà/);
    soignée = retriageVictim(soignée, "TV-1", { color: "red" }, bennani, at(7));
    const partie = moveVictim(askBed(soignée, "TV-1", AVICENNE, bennani, at(8)), "TV-1", "depart", undefined, bennani, at(9));
    expect([...occupiedBeds(partie)]).toEqual([]);
    // Retour : à l'hôpital de campagne d'où elle est partie, pas au point.
    expect(moveVictim(partie, "TV-1", "return", undefined, bennani, at(10)).victims[0]).toMatchObject({ stage: "hospital", destination: "HMC Amizmiz" });
    expect(moveVictim(partie, "TV-1", "arrive", undefined, bennani, at(40)).victims[0].admitted).toMatchObject({ id: "H4" });
  });

  it("un mort ne s'évacue pas et n'est pas laissé libre : son corps va à une morgue", () => {
    const s = avecVictime("black");
    expect(() => askBed(s, "TV-1", AVICENNE, chraibi, at(5))).toThrow(/décès/i);
    expect(() => moveVictim(s, "TV-1", "release", undefined, chraibi, at(5))).toThrow(/confiez le corps/);
    expect(() => moveVictim(avecVictime(), "TV-1", "morgue", undefined, chraibi, at(5))).toThrow(TriageValidationError);
  });

  it("l'historique garde l'enregistrement en tête et les gestes les plus récents", () => {
    let s = avecVictime();
    for (let i = 0; i < TRIAGE_LIMITS.history + 5; i++) s = retriageVictim(s, "TV-1", { color: "red" }, chraibi, at(10 + i));
    const h = s.victims[0].history;
    expect(h).toHaveLength(TRIAGE_LIMITS.history);
    expect(h[0].kind).toBe("tagged");
    expect(h.at(-1)?.at).toBe(at(10 + TRIAGE_LIMITS.history + 4));
  });

  it("une fiche se retire ; son point se retire ensuite", () => {
    const s = removeVictim(avecVictime(), "TV-1");
    expect(s.victims).toEqual([]);
    expect(removePoint(s, "TP-1").points).toEqual([]);
    expect(() => removeVictim(s, "TV-1")).toThrow(TriageNotFoundError);
  });
});

describe("Triage — relecture d'un état enregistré", () => {
  it("relit un état valide tel quel", () => {
    const refusé = answerBed(askBed(avecVictime(), "TV-1", YOUSSEF, chraibi, at(2)), "TV-1", YOUSSEF, { accept: false, reason: "Bloc saturé." }, bennani, at(3));
    const s = enRoute(refusé);
    expect(restoreTriageState(JSON.parse(JSON.stringify({ ...s, pointSeq: 1, victimSeq: 1 })))).toEqual({ ...s, pointSeq: 1, victimSeq: 1 });
  });

  it("une évacuation d'avant les réservations se termine : elle arrive là où elle allait", () => {
    const s = avecVictime();
    const ancienne = restoreTriageState({ ...s, victims: [{ ...s.victims[0], stage: "evacuating", destination: "CHU Mohammed VI" }] });
    expect(movesOf(ancienne.victims[0], false)).toEqual(["arrive", "return"]);
    expect(moveVictim(ancienne, "TV-1", "arrive", undefined, chraibi, at(9)).victims[0]).toMatchObject({ stage: "hospital", destination: "CHU Mohammed VI" });
  });

  it("écarte l'illisible, les fiches sans point et les étiquettes en double ; les compteurs ne reculent pas", () => {
    const s = avecVictime();
    const raw = {
      points: [...s.points, { id: "TP-7" }, null],
      victims: [
        ...s.victims,
        { ...s.victims[0], id: "TV-2", tag: "t-1042" },
        { ...s.victims[0], id: "TV-3", tag: "T-2", pointId: "TP-9" },
        { ...s.victims[0], id: "TV-4", tag: "T-3", color: "blue" },
        { ...s.victims[0], id: "TV-12", tag: "T-4", stage: "site", destination: "HM Avicenne", history: [{ kind: "bad" }, ...s.victims[0].history] },
      ],
      pointSeq: 0,
      victimSeq: 3,
    };
    const r = restoreTriageState(raw);
    expect(r.points.map((p) => p.id)).toEqual(["TP-1"]);
    expect(r.victims.map((v) => v.id)).toEqual(["TV-1", "TV-12"]);
    expect(r.victims[1]).toMatchObject({ destination: "", history: s.victims[0].history });
    expect(r).toMatchObject({ pointSeq: 1, victimSeq: 12 });
    expect(restoreTriageState("n'importe quoi")).toEqual(emptyTriageState());
  });
});
