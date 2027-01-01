import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Relevé des dommages côté poste : lectures pures de l'écran, et la tranche du
// magasin contre un serveur simulé.
//
// Tenus ici : les chiffres d'en-tête et le filtre ; le sens d'une réévaluation ;
// qui reste à reloger, et où ; ce que chaque constat appelle ; pas de requête tant que les droits sont inconnus,
// ni pour un rôle qui ne lit pas le relevé ; le relevé rendu par un geste
// remplace celui du magasin ; un refus dit pourquoi ; une fiche retirée
// ailleurs fait relire ; une lecture partie avant un geste ne ramène pas
// l'état d'avant.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getDamage: vi.fn(),
  recordDamage: vi.fn(),
  reassessDamage: vi.fn(),
  deleteDamage: vi.fn(),
  relocateDamage: vi.fn(),
  getArrivals: vi.fn(),
  announceArrival: vi.fn(),
  closeArrival: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createDamageSlice, type DamageSlice } from "@/lib/store/slices/damage";
import {
  filterAssessments,
  followUps,
  placesServing,
  RECHECK_MS,
  sheltersFor,
  summarise,
  toRehouse,
  trendOf,
  type ArrivalView,
  type DamageAssessment,
  type DamageBoardView,
} from "@/lib/damage";
import type { Permissions } from "@/lib/permissions";
import type { TracingView } from "@/lib/tracings";

function fiche(over: Partial<DamageAssessment> = {}): DamageAssessment {
  return {
    id: "EV-1",
    incidentId: "INC-1",
    ll: [-8, 31],
    kind: "public",
    displaced: 0,
    building: "École primaire",
    zone: "Amizmiz",
    grade: 3,
    habitability: "restricted",
    note: "",
    at: "2026-12-15T08:00:00.000Z",
    assessor: "m.terrain",
    assessorName: "Sgt. H. Sebti",
    history: [],
    ...over,
  };
}

describe("relevé des dommages — lectures de l'écran", () => {
  const liste = [
    fiche(),
    fiche({ id: "EV-2", kind: "road", building: "Pont routier", zone: "Oued Rheraya", grade: 4, habitability: "no", note: "Pile déchaussée" }),
    fiche({ id: "EV-3", building: "Château d'eau", zone: " amizmiz ", grade: 1, habitability: "ok", assessorName: "Lt. K. Bouazza" }),
  ];

  it("compte les constats, ce qui est hors d'usage, les routes coupées et les accès restreints", () => {
    expect(summarise(liste)).toEqual({ total: 3, out: 1, restricted: 1, cutRoads: 1 });
    expect(summarise([])).toEqual({ total: 0, out: 0, restricted: 0, cutRoads: 0 });
  });

  it("filtre par état et cherche dans la nature, le bâtiment, le lieu, l'évaluateur et la note", () => {
    expect(filterAssessments(liste, "all", "route", (k) => (k === "road" ? "Route ou pont" : "Bâtiment")).map((d) => d.id)).toEqual(["EV-2"]);
    expect(filterAssessments(liste, "no", "").map((d) => d.id)).toEqual(["EV-2"]);
    expect(filterAssessments(liste, "all", "bouazza").map((d) => d.id)).toEqual(["EV-3"]);
    expect(filterAssessments(liste, "all", "DÉCHAUSSÉE").map((d) => d.id)).toEqual(["EV-2"]);
    expect(filterAssessments(liste, "ok", "pont")).toEqual([]);
  });

  it("dit si le dernier constat a aggravé, amélioré ou confirmé la fiche", () => {
    const avant = { grade: 3, habitability: "restricted", displaced: 0, note: "", at: "2026-12-14T08:00:00.000Z", assessor: "a", assessorName: "A" } as const;
    expect(trendOf(fiche())).toBeNull();
    expect(trendOf(fiche({ grade: 4, history: [avant] }))).toBe("worse");
    expect(trendOf(fiche({ grade: 3, habitability: "no", history: [avant] }))).toBe("worse");
    expect(trendOf(fiche({ grade: 2, history: [avant] }))).toBe("better");
    expect(trendOf(fiche({ history: [avant] }))).toBe("same");
  });
});

const AT = "2026-12-15T08:00:00.000Z";
const LATER = "2026-12-15T09:00:00.000Z";
const annonce = (over: Partial<ArrivalView> = {}): ArrivalView => ({
  id: "AR-1",
  incidentId: "INC-1",
  damageId: "EV-1",
  shelterId: "AB-1",
  shelterName: "Foyer",
  mayClose: true,
  from: "Douar",
  people: 20,
  received: 0,
  awaited: 20,
  at: LATER,
  by: "a",
  byName: "A",
  ...over,
});

describe("relevé des dommages — reloger", () => {
  const maison = fiche({ kind: "housing", displaced: 46, habitability: "no", at: AT });

  it("déduit ceux qu'un abri attend ou a reçus ; une annonce close ne compte que les arrivés", () => {
    expect(toRehouse(maison, [])).toBe(46);
    expect(toRehouse(maison, [annonce()])).toBe(26);
    expect(toRehouse(maison, [annonce({ received: 12, awaited: 0, closed: { by: "b", byName: "B", at: LATER } })])).toBe(34);
    expect(toRehouse(maison, [annonce({ people: 50, awaited: 50 })])).toBe(0);
    expect(toRehouse(maison, [annonce({ damageId: "EV-2" })])).toBe(46);
  });

  it("un nouveau constat recompte les sans-abri : ce qui était annoncé avant n'en est plus déduit", () => {
    expect(toRehouse({ ...maison, displaced: 15, at: "2026-12-15T10:00:00.000Z" }, [annonce()])).toBe(15);
  });

  const abri = (id: string, free: number, lng: number, incidentId?: string) => ({ id, capacity: free + 10, occupants: 10, ll: [lng, 31], incidentId });
  const abris = [abri("loin", 100, -6), abri("plein", 0, -8), abri("pres", 30, -8.1), abri("sert", 40, -7, "INC-1")];

  it("propose les abris de l'opération d'abord, puis les plus proches, sans les places déjà retenues", () => {
    expect(sheltersFor(abris, [], "INC-1", [-8, 31]).map((x) => x.shelter.id)).toEqual(["sert", "pres", "loin"]);
    expect(sheltersFor(abris, [annonce({ shelterId: "pres", awaited: 30 })], "INC-1", [-8, 31]).map((x) => x.shelter.id)).toEqual(["sert", "loin"]);
    expect(placesServing(abris, [annonce({ shelterId: "sert", awaited: 5 })], ["INC-1"])).toEqual({ shelters: 1, free: 35 });
  });
});

describe("relevé des dommages — ce que chaque constat appelle", () => {
  const now = Date.parse(AT) + 3_600_000;
  const ctx = { live: (id: string) => id === "INC-1", arrivals: [] as ArrivalView[], tracings: [] as TracingView[] | null, now };
  const suites = (d: DamageAssessment, over: Partial<typeof ctx> = {}) => followUps([d], { ...ctx, ...over }).map((x) => x.kind);
  const travail = (status: NonNullable<DamageAssessment["repair"]>["status"], after = 60_000) => ({ id: "BT-1", status, at: new Date(Date.parse(AT) + after).toISOString(), due: AT });
  const trace = (over: Partial<TracingView>) => ({ id: "TR-1", incidentId: "INC-1", kind: "perimeter", state: "active", points: [[-8, 31]], radiusM: 200, ...over }) as TracingView;

  it("reloge d'abord, puis isole le bâtiment qui menace ; un périmètre en place l'a déjà fait, un tracé prévu non", () => {
    const ruine = fiche({ kind: "housing", grade: 5, habitability: "no", displaced: 46 });
    expect(suites(ruine)).toEqual(["rehouse", "cordon"]);
    expect(suites(ruine, { tracings: [trace({})] })).toEqual(["rehouse"]);
    expect(suites(ruine, { tracings: [trace({ state: "planned" } as Partial<TracingView>)] })).toEqual(["rehouse", "cordon"]);
    expect(suites(ruine, { tracings: [trace({ incidentId: "INC-2" })] })).toEqual(["rehouse", "cordon"]);
  });

  it("une route coupée appelle un barrage, qu'un barrage proche annonce déjà", () => {
    const pont = fiche({ kind: "road", grade: 4, habitability: "no", repair: travail("inprogress") });
    expect(suites(pont)).toEqual(["block"]);
    expect(suites(pont, { tracings: [trace({ kind: "roadblock", points: [[-8.01, 31]] } as Partial<TracingView>)] })).toEqual([]);
    expect(suites(pont, { tracings: [trace({ kind: "roadblock", points: [[-8.1, 31]] } as Partial<TracingView>)] })).toEqual(["block"]);
    expect(suites({ ...pont, habitability: "restricted" })).toEqual([]);
  });

  it("ce qui est coupé appelle un travail, puis un nouveau constat quand le travail est contrôlé", () => {
    const pont = (over: Partial<DamageAssessment>) => suites(fiche({ kind: "road", grade: 4, habitability: "no", ...over }), { tracings: null });
    expect(pont({})).toEqual(["repair"]);
    for (const status of ["requested", "approved", "assigned", "inprogress", "done"] as const) expect(pont({ repair: travail(status) })).toEqual([]);
    expect(pont({ repair: travail("verified", 60_000) })).toEqual(["confirm"]);
    expect(suites(fiche({ kind: "road", grade: 4, habitability: "no", repair: travail("verified", 60_000) }))).toEqual(["confirm"]);
    // Repassé après le contrôle, et toujours coupé : un autre travail est à donner.
    expect(pont({ repair: travail("verified", -60_000) })).toEqual(["repair"]);
    expect(pont({ habitability: "ok", repair: travail("verified", 60_000) })).toEqual([]);
    // Une maison inhabitable se reloge et s'isole ; on ne commande pas d'office sa reconstruction.
    expect(pont({ kind: "housing" })).toEqual([]);
  });

  it("un accès restreint se revoit après une journée ; un constat sans opération se rattache ; une opération close n'appelle rien", () => {
    const d = fiche({ at: AT });
    expect(suites(d)).toEqual([]);
    expect(suites(d, { now: Date.parse(AT) + RECHECK_MS + 1 })).toEqual(["recheck"]);
    expect(suites({ ...d, incidentId: undefined } as DamageAssessment)).toEqual(["attach"]);
    expect(suites(fiche({ incidentId: "INC-9", kind: "housing", grade: 5, displaced: 10 }))).toEqual([]);
  });

  it("ne réclame pas un tracé à qui ne lit pas les tracés", () => {
    expect(suites(fiche({ kind: "road", grade: 5, habitability: "no" }), { tracings: null })).toEqual(["repair"]);
  });
});

type Etat = DamageSlice & { permissions: Permissions };

function magasin(permissions: Permissions = null) {
  return create<Etat>()((set, get, api) => ({
    permissions,
    // La tranche ne lit que `permissions` et ses propres champs.
    ...createDamageSlice(set as never, get as never, api as never),
  }));
}

function releve(over: Partial<DamageBoardView> = {}): DamageBoardView {
  return { assessments: [], canRecord: true, canReassess: true, canDelete: false, ...over };
}

const ok = (data: DamageBoardView) => ({ data, response: new Response(null, { status: 200 }) });
const refus = (status: number) => ({ data: undefined, response: new Response(null, { status }) });
const nouvelle = { incidentId: "INC-1", kind: "public" as const, ll: [-8, 31] as [number, number], building: "École", zone: "Asni", grade: 2, habitability: "ok" as const };

beforeEach(() => {
  for (const f of Object.values(serveur)) f.mockReset();
});

describe("relevé des dommages — la tranche du magasin", () => {
  it("droits inconnus : on attend ; rôle sans damage:view : aucune requête", async () => {
    const attente = magasin(null);
    await attente.getState().loadDamage();
    expect(attente.getState().damageStatus).toBe("idle");
    const sans = magasin(["dashboard:view"]);
    await sans.getState().loadDamage();
    expect(sans.getState().damageStatus).toBe("denied");
    expect(serveur.getDamage).not.toHaveBeenCalled();
  });

  it("lit le relevé ; un serveur muet garde le dernier relevé affiché", async () => {
    const s = magasin(["damage:view"]);
    serveur.getDamage.mockResolvedValueOnce(ok(releve({ assessments: [fiche()] })));
    await s.getState().loadDamage();
    expect(s.getState().damageStatus).toBe("ready");
    serveur.getDamage.mockRejectedValueOnce(new Error("réseau"));
    await s.getState().loadDamage();
    expect(s.getState().damageStatus).toBe("ready");
    expect(s.getState().damageBoard?.assessments).toHaveLength(1);
  });

  it("un geste abouti remplace le relevé ; un refus dit pourquoi", async () => {
    const s = magasin(["damage:view", "damage:create", "damage:update"]);
    serveur.recordDamage.mockResolvedValueOnce(ok(releve({ assessments: [fiche({ id: "EV-9" })] })));
    expect(await s.getState().recordDamage(nouvelle)).toEqual({ ok: true });
    expect(s.getState().damageBoard?.assessments[0].id).toBe("EV-9");
    serveur.recordDamage.mockResolvedValueOnce(refus(400));
    expect(await s.getState().recordDamage(nouvelle)).toEqual({ ok: false, reason: "invalid" });
    serveur.reassessDamage.mockResolvedValueOnce(refus(403));
    expect(await s.getState().reassessDamage("EV-9", { grade: 4, habitability: "no" })).toEqual({ ok: false, reason: "denied" });
    serveur.deleteDamage.mockRejectedValueOnce(new Error("réseau"));
    expect(await s.getState().deleteDamage("EV-9")).toEqual({ ok: false, reason: "network" });
    expect(s.getState().damageBoard?.assessments[0].id).toBe("EV-9");
  });

  it("rend les mots du serveur quand il refuse une annonce, et range l'état qu'il renvoie", async () => {
    const s = magasin(["damage:view", "shelters:view"]);
    const body = { shelterId: "AB-1", incidentId: "INC-1", damageId: "EV-1", from: "Douar", people: 5 };
    serveur.announceArrival.mockResolvedValueOnce({ data: undefined, error: { message: "Il reste 3 places dans cet abri." }, response: new Response(null, { status: 409 }) });
    expect(await s.getState().announceArrival(body)).toMatchObject({ ok: false, said: "Il reste 3 places dans cet abri." });
    serveur.announceArrival.mockResolvedValueOnce({ data: { arrivals: [annonce()], mayAnnounce: true }, response: new Response(null, { status: 201 }) });
    expect(await s.getState().announceArrival(body)).toEqual({ ok: true });
    expect(s.getState().arrivalsBoard?.arrivals).toHaveLength(1);
  });

  it("une fiche retirée ailleurs (404) fait relire le relevé", async () => {
    const s = magasin(["damage:view", "damage:update"]);
    serveur.reassessDamage.mockResolvedValueOnce(refus(404));
    serveur.getDamage.mockResolvedValueOnce(ok(releve()));
    expect(await s.getState().reassessDamage("EV-1", { grade: 2, habitability: "ok" })).toEqual({ ok: false, reason: "missing" });
    await vi.waitFor(() => expect(serveur.getDamage).toHaveBeenCalledTimes(1));
  });

  it("une lecture partie avant un geste ne ramène pas l'état d'avant", async () => {
    const s = magasin(["damage:view", "damage:create"]);
    let rendre: (v: unknown) => void = () => {};
    serveur.getDamage.mockReturnValueOnce(new Promise((r) => (rendre = r)));
    const lecture = s.getState().loadDamage();
    serveur.recordDamage.mockResolvedValueOnce(ok(releve({ assessments: [fiche({ id: "EV-2" })] })));
    await s.getState().recordDamage(nouvelle);
    rendre(ok(releve()));
    await lecture;
    expect(s.getState().damageBoard?.assessments.map((d) => d.id)).toEqual(["EV-2"]);
  });
});
