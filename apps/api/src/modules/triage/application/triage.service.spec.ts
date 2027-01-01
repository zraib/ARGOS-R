// ============================================================================
// IRIS — cas d'usage du triage de masse, avec des adaptateurs en mémoire
// ============================================================================

import { TriageService, type TriageReader } from "@/modules/triage/application/triage.service";
import type { BedSite } from "@/modules/triage/domain/beds";
import { TriageAccessError, TriageNotFoundError, TriageStateError, emptyTriageState, restoreTriageState, type TriageCount, type TriageState } from "@/modules/triage/domain/triage";
import { demoTriageState, withoutDemo } from "@/modules/triage/infrastructure/demo-triage";
import type { BedStep, TriageStore } from "@/modules/triage/ports/triage.ports";

class MemoryStore implements TriageStore {
  saved: TriageState[] = [];
  constructor(private initial: TriageState = emptyTriageState()) {}
  load(): TriageState {
    return this.initial;
  }
  save(state: TriageState): void {
    this.saved.push(JSON.parse(JSON.stringify(state)) as TriageState);
  }
}

const reader = (username: string, patch: Partial<TriageReader> = {}): TriageReader => ({
  username,
  canRecord: true,
  canUpdate: true,
  canDelete: false,
  civil: false,
  reaches: (id) => id === "INC-1",
  sees: () => true,
  leads: () => true,
  ...patch,
});
/** L'équipe opérations du PC tactique de l'incident INC-1. */
const OPS = reader("m.bennani");
/** Le responsable de l'hôpital de campagne FH-1, celui de FH-1 à l'hôpital H2, et un civil qui lit. */
const CHEF_HMC = reader("n.hmc", { site: { kind: "field_hospital", id: "FH-1" }, reaches: () => false });
const DIRECTEUR = reader("s.h2", { site: { kind: "hospital", id: "H2" }, canRecord: false, canUpdate: false, reaches: () => false });
const CIVIL = reader("o.pco", { canRecord: false, canUpdate: false, civil: true, sees: (_k, id) => id !== "H2" });

const bed = (kind: BedSite["kind"], id: string, answers: boolean): BedSite => ({
  kind, id, nom: `Nom ${id}`, ville: "", military: id !== "HC1", ll: [-8, 31], free: 1, icuFree: null, specialties: [], answers,
});

function setup(initial?: TriageState, serves: { incidentId?: string } = {}) {
  const store = new MemoryStore(initial);
  let events = 0;
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const sites = [bed("hospital", "H2", true), bed("hospital", "HC1", false), bed("field_hospital", "FH-1", true)];
  const beds = { reserved: new Map<string, number>(), shifts: [] as string[] };
  const told: BedStep[] = [];
  let tolls: ReadonlyMap<string, TriageCount> = new Map();
  const entrusted: Record<string, unknown>[] = [];
  const free = (s: BedSite) => ({ ...s, free: s.free - (beds.reserved.get(`${s.kind}:${s.id}`) ?? 0) });
  const service = new TriageService(
    store,
    { nameOf: (u) => (u === "m.bennani" ? "Méd. Cne. H. Bennani" : "") },
    { open: () => [{ id: "INC-1", titre: "Séisme" }, { id: "INC-2", titre: "Crues" }], titleOf: (id) => (id === "INC-1" ? "Séisme" : "Crues"), positionOf: () => [-8, 31], count: (counts) => void (tolls = counts) },
    {
      sites: () => sites.map(free),
      site: (kind, id) => sites.filter((s) => s.kind === kind && s.id === id).map(free)[0],
      field: (id) => (id === "FH-1" ? { id, nom: "Nom FH-1", ll: [-8, 31], parentId: "H2", open: true, answers: true, ...serves } : undefined),
      setReserved: (counts) => void (beds.reserved = new Map(counts)),
      shift: (kind, id, delta) => void beds.shifts.push(`${kind}:${id}${delta > 0 ? "+" : ""}${delta}`),
    },
    {
      entrust: (body, from, teller) => {
        if (body.mid === "M9") throw new TriageNotFoundError("Site mortuaire introuvable : M9.");
        entrusted.push({ ...body, from, by: teller.username });
        return { id: body.mid, nom: `Nom ${body.mid}`, recordId: `DVI-${entrusted.length}` };
      },
    },
    { changed: () => void events++, bed: (step) => void told.push(step) },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, beds, told, entrusted, events: () => events, tolls: () => tolls };
}

describe("TriageService", () => {
  it("ouvre des points et enregistre des victimes au nom du compte, à l'heure du serveur", () => {
    const { service, store, events } = setup();
    service.openPoint({ name: "PMA Amizmiz" }, OPS);
    service.openPoint({ name: "PMA Asni" }, reader("m.inconnu"));
    const v = service.record({ tag: "T-1", color: "red", pointId: "TP-2" }, OPS);
    expect(v.points.map((p) => [p.id, p.name, p.byName])).toEqual([
      ["TP-1", "PMA Amizmiz", "Méd. Cne. H. Bennani"],
      ["TP-2", "PMA Asni", "m.inconnu"],
    ]);
    expect(v.victims.map((x) => [x.id, x.tag, x.pointId, x.triagedAt, x.history[0].byName])).toEqual([
      ["TV-1", "T-1", "TP-2", "2026-12-15T10:03:00.000Z", "Méd. Cne. H. Bennani"],
    ]);
    expect(v.points[0]).toMatchObject({ incidentId: "INC-1", serves: "Séisme", canKeep: true });
    expect(v.victims[0]).toMatchObject({ pointName: "PMA Asni", incidentId: "INC-1", gestures: ["release", "ask_bed", "retriage"] });
    expect(store.saved.at(-1)).toMatchObject({ pointSeq: 2, victimSeq: 1 });
    expect(events()).toBe(3);
  });

  it("range les points ouverts d'abord, et les fiches par étape, catégorie, puis la plus ancienne", () => {
    const { service } = setup();
    service.openPoint({ name: "A" }, OPS);
    service.openPoint({ name: "B" }, OPS);
    for (const [tag, color] of [["T-1", "green"], ["T-2", "red"], ["T-3", "black"], ["T-4", "red"], ["T-5", "yellow"]] as const) {
      service.record({ tag, color, pointId: "TP-2" }, OPS);
    }
    service.askBed("TV-2", { kind: "hospital", id: "HC1" }, OPS);
    service.move("TV-2", "depart", OPS);
    const v = service.changePoint("TP-1", { open: false }, OPS);
    expect(v.points.map((p) => p.id)).toEqual(["TP-2", "TP-1"]);
    expect(v.victims.map((x) => x.tag)).toEqual(["T-4", "T-5", "T-1", "T-3", "T-2"]);
  });

  it("le bilan de l'opération suit le tri : morts et blessés, les militaires à part", () => {
    const { service, tolls } = setup();
    service.openPoint({ name: "PMA Amizmiz" }, OPS);
    for (const [tag, color, military] of [["T-1", "red", false], ["T-2", "green", false], ["T-3", "black", false], ["T-4", "yellow", true]] as const) {
      service.record({ tag, color, pointId: "TP-1", military }, OPS);
    }
    expect(tolls().get("INC-1")).toEqual({ civil: { dead: 1, wounded: 2 }, military: { dead: 0, wounded: 1 } });
    // Laissée libre, elle reste une blessée de l'opération.
    service.move("TV-2", "release", OPS);
    expect(tolls().get("INC-1")?.civil.wounded).toBe(2);
  });

  it("un changement nul n'enregistre ni ne diffuse rien ; un refus non plus", () => {
    const { service, store, events } = setup();
    service.openPoint({ name: "PMA Amizmiz" }, OPS);
    service.changePoint("TP-1", { name: "PMA Amizmiz", open: true }, OPS);
    expect(store.saved).toHaveLength(1);
    expect(() => service.openPoint({ name: "pma amizmiz" }, OPS)).toThrow(TriageStateError);
    expect(store.saved).toHaveLength(1);
    expect(events()).toBe(1);
  });

  it("retirer une fiche ne libère pas son numéro de fiche", () => {
    const { service } = setup();
    service.openPoint({ name: "PMA Amizmiz" }, OPS);
    service.record({ tag: "T-1", color: "red", pointId: "TP-1" }, OPS);
    expect(service.removeVictim("TV-1", OPS).victims).toEqual([]);
    expect(service.record({ tag: "T-1", color: "red", pointId: "TP-1" }, OPS).victims[0].id).toBe("TV-2");
  });

  it("la démonstration est marquée, cohérente, reprend la numérotation après elle, et sort d'un bloc", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    const demo = demoTriageState(now);
    const parPoint = (id: string) => demo.victims.filter((v) => v.pointId === id).length;
    expect([parPoint("TP-1"), parPoint("TP-2"), parPoint("TP-3")]).toEqual([54, 33, 20]);
    expect(demo.points.find((p) => p.id === "TP-4")?.open).toBe(false);
    expect([...demo.points, ...demo.victims].every((x) => x.seeded === true)).toBe(true);
    // Chaque fiche commence par son enregistrement, dans l'ordre du temps, avant maintenant.
    for (const v of demo.victims) {
      expect(v.history[0]).toMatchObject({ kind: "tagged", at: v.triagedAt });
      expect(v.updatedAt).toBe(v.history.at(-1)?.at);
      const times = v.history.map((e) => Date.parse(e.at));
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(times.at(-1)! < now.getTime()).toBe(true);
      // Une destination n'existe qu'en évacuation ou à l'hôpital ; un décédé reste au point ; personne n'est en route sans lit.
      expect(v.destination !== "").toBe(v.stage === "evacuating" || v.stage === "hospital");
      if (v.color === "black") expect(v.stage).toBe("site");
      expect(v.bed?.state === "reserved" && v.stage !== "site").toBe(v.stage === "evacuating");
      expect(v.admitted !== undefined).toBe(v.stage === "hospital");
    }
    // Un point fermé n'a plus personne sur site.
    expect(demo.victims.some((v) => v.pointId === "TP-4" && (v.stage === "site" || v.stage === "evacuating"))).toBe(false);
    expect(new Set(demo.victims.map((v) => v.tag)).size).toBe(demo.victims.length);

    expect(demo.victims.filter((v) => v.bed?.state === "asked").map((v) => v.bed?.id).sort()).toEqual(["FH-1", "H2"]);

    const { service } = setup({ ...demo, points: demo.points.map((p) => ({ ...p, incidentId: "INC-1" })) });
    const v = service.record({ tag: "T-9001", color: "yellow", pointId: "TP-1" }, OPS);
    const ajoutée = v.victims.find((x) => x.tag === "T-9001")!;
    expect(ajoutée.id).toBe(`TV-${demo.victims.length + 1}`);
    expect(v.victims.some((x) => "seeded" in x) || v.points.some((x) => "seeded" in x)).toBe(false);
    // Hors démonstration : la fiche de l'opérateur reste, et son point avec elle.
    const { state, points, victims } = withoutDemo({ ...demo, victims: [...demo.victims, { ...ajoutée }] });
    expect(victims).toBe(demo.victims.length);
    expect(points).toBe(demo.points.length - 1);
    expect(state.victims.map((x) => x.tag)).toEqual(["T-9001"]);
    expect(state.points).toEqual([expect.not.objectContaining({ seeded: true })]);
    expect(state.points[0].id).toBe("TP-1");
  });

  it("le lit réservé, l'arrivée et le départ se comptent dans l'établissement, une seule fois", () => {
    const { service, beds, told } = setup();
    service.openPoint({ name: "PMA" }, OPS);
    for (const tag of ["T-1", "T-2"]) service.record({ tag, color: "red", pointId: "TP-1" }, OPS);
    service.askBed("TV-1", { kind: "hospital", id: "H2" }, OPS);
    expect(beds.reserved.size).toBe(0);
    expect(service.view(DIRECTEUR).victims.map((v) => [v.id, v.gestures])).toEqual([["TV-1", ["answer_bed"]]]);
    service.answerBed("TV-1", { accept: true }, DIRECTEUR);
    expect([...beds.reserved]).toEqual([["hospital:H2", 1]]);
    // C'était le dernier lit : personne d'autre ne peut le demander.
    expect(() => service.askBed("TV-2", { kind: "hospital", id: "H2" }, OPS)).toThrow(/Plus de lit libre/);
    expect(service.optionsFor("TV-2", OPS).map((o) => o.id)).toEqual(["HC1", "FH-1"].sort((a, b) => a.localeCompare(b)));
    service.move("TV-1", "depart", OPS);
    // L'hôpital confirme lui-même l'arrivée ; il ne tient rien d'autre de la fiche.
    expect(service.view(DIRECTEUR).victims[0].gestures).toEqual(["arrive"]);
    expect(() => service.move("TV-1", "return", DIRECTEUR)).toThrow(TriageAccessError);
    service.move("TV-1", "arrive", DIRECTEUR);
    expect(beds.reserved.size).toBe(0);
    expect(beds.shifts).toEqual(["hospital:H2+1"]);
    expect(told.map((t) => t.step)).toEqual(["asked", "accepted", "departed"]);
  });

  it("un refus dit à celui qui a demandé quel établissement suit", () => {
    const { service, told } = setup();
    service.openPoint({ name: "PMA" }, OPS);
    service.record({ tag: "T-1", color: "yellow", pointId: "TP-1", military: true }, OPS);
    expect(service.optionsFor("TV-1", OPS).map((o) => o.id)).toEqual(["FH-1", "H2", "HC1"]);
    service.askBed("TV-1", { kind: "field_hospital", id: "FH-1" }, OPS);
    service.answerBed("TV-1", { accept: false, reason: "Plus de chirurgien." }, CHEF_HMC);
    expect(told.at(-1)).toMatchObject({ step: "refused", reason: "Plus de chirurgien.", next: "Nom H2" });
    expect(service.optionsFor("TV-1", OPS).at(-1)).toMatchObject({ id: "FH-1", refused: "Plus de chirurgien." });
  });

  it("le tri d'entrée d'un hôpital de campagne est tenu par son responsable, les autres le lisent (réponse 67)", () => {
    const { service, beds } = setup();
    expect(service.view(CHEF_HMC).opensFor).toEqual([{ kind: "field_hospital", id: "FH-1", nom: "Nom FH-1" }]);
    expect(() => service.openPoint({ name: "PMA", incidentId: "INC-1" }, CHEF_HMC)).toThrow(TriageAccessError);
    service.openPoint({ name: "Entrée" }, CHEF_HMC);
    const v = service.record({ tag: "T-1", color: "yellow", pointId: "TP-1" }, CHEF_HMC);
    expect(v.points[0]).toMatchObject({ fieldHospitalId: "FH-1", serves: "Nom FH-1", canKeep: true });
    expect(v.victims[0].gestures).toEqual(["admit", "release", "ask_bed", "retriage"]);
    expect(service.view(OPS)).toMatchObject({ points: [{ canKeep: false }], victims: [{ gestures: [] }] });
    expect(() => service.record({ tag: "T-2", color: "red", pointId: "TP-1" }, OPS)).toThrow(TriageAccessError);
    service.move("TV-1", "admit", CHEF_HMC);
    // L'hôpital de rattachement est proposé d'abord, et lit le tri de son hôpital de campagne.
    expect(service.optionsFor("TV-1", CHEF_HMC)[0]).toMatchObject({ id: "H2", attached: true });
    expect(service.view(DIRECTEUR).victims).toHaveLength(1);
    service.askBed("TV-1", { kind: "hospital", id: "HC1" }, CHEF_HMC);
    service.move("TV-1", "depart", CHEF_HMC);
    expect(beds.shifts).toEqual(["field_hospital:FH-1+1", "field_hospital:FH-1-1"]);
  });

  it("l'entrée d'un hôpital de campagne trie pour l'opération qu'il sert, et garde celle du jour de son ouverture", () => {
    const serves: { incidentId?: string } = {};
    const { service } = setup(undefined, serves);
    // Ouverte avant que l'hôpital ait une opération : elle prend celle qu'on lui donne.
    service.openPoint({ name: "Entrée" }, CHEF_HMC);
    service.record({ tag: "T-1", color: "red", pointId: "TP-1" }, CHEF_HMC);
    expect(service.ofIncident("INC-1", OPS).victims).toEqual([]);
    serves.incidentId = "INC-1";
    expect(service.ofIncident("INC-1", OPS).victims.map((v) => v.id)).toEqual(["TV-1"]);
    service.openPoint({ name: "Entrée est" }, CHEF_HMC);
    serves.incidentId = "INC-2";
    expect(service.ofIncident("INC-1", OPS).points.map((p) => p.id)).toEqual(["TP-2"]);
  });

  it("chaque opération a son tri : hors de portée, un point et ses fiches n'existent pas", () => {
    const { service } = setup();
    service.openPoint({ name: "PMA" }, OPS);
    service.record({ tag: "T-1", color: "red", pointId: "TP-1" }, OPS);
    const ailleurs = reader("z.autre", { reaches: (id) => id === "INC-2" });
    expect(service.view(ailleurs)).toMatchObject({ points: [], victims: [], opensFor: [{ id: "INC-2" }] });
    expect(() => service.openPoint({ name: "PMA 2", incidentId: "INC-1" }, ailleurs)).toThrow(TriageAccessError);
    expect(() => service.record({ tag: "T-2", color: "red", pointId: "TP-1" }, ailleurs)).toThrow(TriageNotFoundError);
    expect(() => service.move("TV-1", "release", ailleurs)).toThrow(TriageNotFoundError);
  });

  it("un compte civil suit la victime sans savoir qu'elle est militaire, ni où est l'hôpital militaire", () => {
    const { service } = setup();
    service.openPoint({ name: "PMA" }, OPS);
    service.record({ tag: "T-1", color: "red", pointId: "TP-1", military: true }, OPS);
    service.askBed("TV-1", { kind: "hospital", id: "H2" }, OPS);
    expect(service.view(OPS).victims[0]).toMatchObject({ military: true, bed: { id: "H2" } });
    const lu = service.view(CIVIL).victims[0];
    expect(lu).not.toHaveProperty("military");
    expect(lu.bed).toMatchObject({ id: "", nom: "Hôpital militaire" });
    expect(lu.history.at(-1)).toMatchObject({ kind: "bed_asked", destination: "Hôpital militaire" });
    expect(lu.gestures).toEqual([]);
  });

  it("l'entrée d'un hôpital de campagne militaire compte dans l'opération, sans que le civil sache lequel", () => {
    const at = "2026-12-15T09:00:00.000Z";
    const { service } = setup({
      points: [{ id: "TP-1", name: "Entrée HMC", open: true, incidentId: "INC-1", fieldHospitalId: "FH-1", createdAt: at, by: "n.hmc", byName: "", updatedAt: at }],
      victims: [], pointSeq: 1, victimSeq: 0,
    });
    service.record({ tag: "T-1", color: "yellow", pointId: "TP-1" }, CHEF_HMC);
    const lu = service.view({ ...CIVIL, sees: (_k, id) => id !== "FH-1" });
    expect(lu.points[0]).toMatchObject({ name: "Entrée d'un hôpital militaire", serves: "Séisme", incidentId: "INC-1", canKeep: false });
    expect(lu.points[0]).not.toHaveProperty("fieldHospitalId");
    expect(lu.victims[0]).toMatchObject({ pointName: "Entrée d'un hôpital militaire", incidentId: "INC-1" });
    expect(service.view(OPS).points[0]).toMatchObject({ name: "Entrée HMC", serves: "Nom FH-1" });
  });

  it("un mort part vers une morgue : du point de tri quand le décès est constaté, ou de l'établissement qui le soigne", () => {
    const { service, beds, entrusted } = setup();
    service.openPoint({ name: "PMA Amizmiz" }, OPS);
    service.record({ tag: "T-1", color: "black", pointId: "TP-1", military: true }, OPS);
    service.record({ tag: "T-2", color: "red", pointId: "TP-1" }, OPS);
    const of = (id: string, r: TriageReader) => service.view(r).victims.find((v) => v.id === id)!;
    expect(of("TV-1", OPS).gestures).toContain("entrust");
    expect(of("TV-1", CIVIL).gestures).toEqual([]);
    expect(service.pending("INC-1").points[0]).toMatchObject({ waiting: 1, bodies: 1 });
    // Un blessé n'est pas un mort : on le constate d'abord. Une morgue inconnue ne change rien à la fiche.
    expect(() => service.entrust("TV-2", { mid: "M1" }, OPS)).toThrow(/Constatez d'abord/);
    expect(() => service.entrust("TV-1", { mid: "M9" }, OPS)).toThrow(TriageNotFoundError);
    expect(of("TV-1", OPS).stage).toBe("site");

    service.entrust("TV-1", { mid: "M1", lastName: "Idrissi" }, OPS);
    expect(entrusted).toEqual([{ mid: "M1", lastName: "Idrissi", tag: "T-1", incidentId: "INC-1", military: true, from: { label: "PMA Amizmiz" }, by: "m.bennani" }]);
    expect(of("TV-1", OPS)).toMatchObject({ stage: "morgue", destination: "Nom M1", body: { id: "M1", recordId: "DVI-1" }, gestures: [] });
    expect(service.pending("INC-1").points[0]).toMatchObject({ waiting: 1, bodies: 0 });
    expect(() => service.entrust("TV-1", { mid: "M1" }, OPS)).toThrow(/déjà confié/);

    // Admise à l'hôpital H2, elle y meurt : son directeur l'annonce, et le lit se libère.
    service.askBed("TV-2", { kind: "hospital", id: "H2" }, OPS);
    service.answerBed("TV-2", { accept: true }, DIRECTEUR);
    service.move("TV-2", "depart", OPS);
    expect(() => service.entrust("TV-2", { mid: "M1" }, OPS)).toThrow(/en route/);
    service.move("TV-2", "arrive", DIRECTEUR);
    expect(of("TV-2", DIRECTEUR).gestures).toEqual(["entrust"]);
    expect(of("TV-2", OPS).gestures).not.toContain("entrust");
    const v = service.entrust("TV-2", { mid: "M1" }, DIRECTEUR).victims.find((x) => x.id === "TV-2");
    // Le directeur ne la suit plus : elle n'est plus chez lui.
    expect(v).toBeUndefined();
    expect(entrusted[1]).toMatchObject({ from: { site: { kind: "hospital", id: "H2" }, label: "Nom H2" }, by: "s.h2" });
    expect(of("TV-2", OPS)).toMatchObject({ color: "black", stage: "morgue", history: expect.arrayContaining([expect.objectContaining({ kind: "moved", stage: "morgue", destination: "Nom M1" })]) });
    expect(beds.shifts).toEqual(["hospital:H2+1", "hospital:H2-1"]);
  });

  it("une morgue militaire se tait pour un civil, et l'état se relit avec elle", () => {
    const { service, store } = setup();
    service.openPoint({ name: "PMA Amizmiz" }, OPS);
    service.record({ tag: "T-1", color: "black", pointId: "TP-1" }, OPS);
    service.entrust("TV-1", { mid: "M1" }, OPS);
    const civil = reader("o.pco", { canRecord: false, canUpdate: false, civil: true, sees: (kind) => kind !== "morgue" });
    const lu = service.view(civil).victims[0];
    expect(lu).toMatchObject({ destination: "Morgue militaire", body: { id: "", nom: "Morgue militaire", recordId: "" } });
    expect(JSON.stringify(lu)).not.toContain("Nom M1");
    const relu = setup(restoreTriageState(store.saved.at(-1))).service;
    expect(relu.view(OPS).victims[0]).toMatchObject({ stage: "morgue", body: { id: "M1", nom: "Nom M1", recordId: "DVI-1" } });
  });
});
