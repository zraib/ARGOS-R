// ============================================================================
// IRIS — règles du triage de masse (domaine pur)
// ============================================================================

import {
  STAGE_MOVES,
  TRIAGE_LIMITS,
  TriageNotFoundError,
  TriageStateError,
  TriageValidationError,
  changePoint,
  emptyTriageState,
  moveVictim,
  openPoint,
  recordVictim,
  removePoint,
  removeVictim,
  restoreTriageState,
  retriageVictim,
  type TriageState,
} from "@/modules/triage/domain/triage";

const bennani = { username: "m.bennani", name: "Méd. Cne. H. Bennani" };
const chraibi = { username: "r.chraibi", name: "Adj. R. Chraibi" };
const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();

/** Un point ouvert, TP-1. */
function avecPoint(): TriageState {
  return openPoint(emptyTriageState(), "  PMA   Amizmiz ", bennani, at(0), "TP-1");
}

/** Un point ouvert et une victime rouge sur site, TV-1. */
function avecVictime(color = "red"): TriageState {
  return recordVictim(avecPoint(), { tag: " T-1042 ", color, pointId: "TP-1" }, bennani, at(1), "TV-1");
}

describe("Triage — points de tri", () => {
  it("ouvre un point au nom nettoyé, à l'heure du serveur et au nom du compte", () => {
    expect(avecPoint().points).toEqual([
      { id: "TP-1", name: "PMA Amizmiz", open: true, createdAt: at(0), by: "m.bennani", byName: "Méd. Cne. H. Bennani", updatedAt: at(0) },
    ]);
  });

  it("refuse un nom vide, trop long, ou déjà porté par un point ouvert (casse ignorée)", () => {
    expect(() => openPoint(emptyTriageState(), "  ", bennani, at(0), "TP-1")).toThrow(TriageValidationError);
    expect(() => openPoint(emptyTriageState(), "x".repeat(TRIAGE_LIMITS.nameChars + 1), bennani, at(0), "TP-1")).toThrow(TriageValidationError);
    expect(() => openPoint(avecPoint(), "pma amizmiz", bennani, at(1), "TP-2")).toThrow(TriageStateError);
    // Fermé, le nom se reprend.
    const fermé = changePoint(avecPoint(), "TP-1", { open: false }, at(1));
    expect(openPoint(fermé, "PMA Amizmiz", bennani, at(2), "TP-2").points).toHaveLength(2);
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
    s = openPoint(s, "PMA Amizmiz", bennani, at(2), "TP-2");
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
    let s = moveVictim(avecVictime(), "TV-1", { stage: "evacuating", destination: "HM Avicenne" }, chraibi, at(5));
    s = retriageVictim(s, "TV-1", { color: "yellow" }, bennani, at(6));
    expect(s.victims[0].color).toBe("yellow");
    // Un décès en route se constate une fois la victime ramenée au point.
    expect(() => retriageVictim(s, "TV-1", { color: "black" }, bennani, at(7))).toThrow(TriageStateError);
    s = moveVictim(s, "TV-1", { stage: "hospital" }, chraibi, at(8));
    expect(() => retriageVictim(s, "TV-1", { color: "red" }, bennani, at(9))).toThrow(/admise/);
    const libre = moveVictim(avecVictime("green"), "TV-1", { stage: "released" }, bennani, at(5));
    expect(() => retriageVictim(libre, "TV-1", { color: "green" }, bennani, at(6))).toThrow(/laissée libre/);
    expect(() => retriageVictim(avecVictime(), "TV-9", { color: "red" }, bennani, at(6))).toThrow(TriageNotFoundError);
  });
});

describe("Triage — parcours de la victime", () => {
  it("passages permis : site → évacuation | sortie ; évacuation → hôpital | site ; ensuite plus rien", () => {
    expect(STAGE_MOVES).toEqual({ site: ["evacuating", "released"], evacuating: ["hospital", "site"], hospital: [], released: [] });
  });

  it("une évacuation part vers une destination nommée ; l'admission la confirme ou la corrige", () => {
    const s = avecVictime();
    expect(() => moveVictim(s, "TV-1", { stage: "evacuating" }, chraibi, at(5))).toThrow(TriageValidationError);
    expect(() => moveVictim(s, "TV-1", { stage: "evacuating", destination: "x".repeat(TRIAGE_LIMITS.destinationChars + 1) }, chraibi, at(5))).toThrow(
      TriageValidationError,
    );
    let e = moveVictim(s, "TV-1", { stage: "evacuating", destination: " HM  Avicenne " }, chraibi, at(5));
    expect(e.victims[0]).toMatchObject({ stage: "evacuating", destination: "HM Avicenne", updatedAt: at(5) });
    expect(e.victims[0].history.at(-1)).toEqual({ kind: "moved", at: at(5), by: "r.chraibi", byName: "Adj. R. Chraibi", stage: "evacuating", destination: "HM Avicenne" });
    const admise = moveVictim(e, "TV-1", { stage: "hospital" }, chraibi, at(30));
    expect(admise.victims[0]).toMatchObject({ stage: "hospital", destination: "HM Avicenne" });
    const déroutée = moveVictim(e, "TV-1", { stage: "hospital", destination: "CHU Mohammed VI" }, chraibi, at(30));
    expect(déroutée.victims[0].destination).toBe("CHU Mohammed VI");
    // Évacuation annulée : retour au point, plus de destination.
    e = moveVictim(e, "TV-1", { stage: "site" }, chraibi, at(6));
    expect(e.victims[0]).toMatchObject({ stage: "site", destination: "" });
    expect(e.victims[0].history.at(-1)).not.toHaveProperty("destination");
  });

  it("refuse le même état, un passage non permis, une étape inconnue", () => {
    const s = avecVictime();
    expect(() => moveVictim(s, "TV-1", { stage: "site" }, chraibi, at(5))).toThrow(/déjà/);
    expect(() => moveVictim(s, "TV-1", { stage: "hospital" }, chraibi, at(5))).toThrow(/site → hospital/);
    expect(() => moveVictim(s, "TV-1", { stage: "morgue" }, chraibi, at(5))).toThrow(TriageValidationError);
    const admise = moveVictim(moveVictim(s, "TV-1", { stage: "evacuating", destination: "HM Avicenne" }, chraibi, at(5)), "TV-1", { stage: "hospital" }, chraibi, at(6));
    expect(() => moveVictim(admise, "TV-1", { stage: "site" }, chraibi, at(7))).toThrow(TriageStateError);
  });

  it("un décès constaté ne quitte pas le point par ce registre", () => {
    const s = avecVictime("black");
    expect(() => moveVictim(s, "TV-1", { stage: "evacuating", destination: "HM Avicenne" }, chraibi, at(5))).toThrow(/décès/i);
    expect(() => moveVictim(s, "TV-1", { stage: "released" }, chraibi, at(5))).toThrow(TriageStateError);
  });

  it("l'historique garde l'enregistrement en tête et les gestes les plus récents", () => {
    let s = avecVictime();
    for (let i = 0; i < TRIAGE_LIMITS.history + 5; i++) {
      s = moveVictim(s, "TV-1", { stage: "evacuating", destination: `D${i}` }, chraibi, at(10 + 2 * i));
      s = moveVictim(s, "TV-1", { stage: "site" }, chraibi, at(11 + 2 * i));
    }
    const h = s.victims[0].history;
    expect(h).toHaveLength(TRIAGE_LIMITS.history);
    expect(h[0].kind).toBe("tagged");
    expect(h.at(-1)?.at).toBe(at(11 + 2 * (TRIAGE_LIMITS.history + 4)));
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
    const s = moveVictim(avecVictime(), "TV-1", { stage: "evacuating", destination: "HM Avicenne" }, chraibi, at(5));
    expect(restoreTriageState(JSON.parse(JSON.stringify({ ...s, pointSeq: 1, victimSeq: 1 })))).toEqual({ ...s, pointSeq: 1, victimSeq: 1 });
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
