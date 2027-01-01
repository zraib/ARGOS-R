import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Registre des plans côté poste : lectures pures de l'écran, et la tranche du
// magasin contre un serveur simulé.
//
// Tenus ici : les chiffres d'en-tête et le filtre ; les passages proposés
// (les mêmes que le serveur, aucun pour un plan déclenché) ; le contenu
// modifiable en brouillon et en révision seulement ; un formulaire inchangé
// n'est pas envoyé ; pas de requête tant que les droits sont inconnus, ni pour
// un rôle qui ne lit pas le registre ; le registre rendu par un geste remplace
// celui du magasin ; un refus dit pourquoi ; un plan changé ailleurs fait
// relire ; une lecture partie avant un geste ne ramène pas l'état d'avant.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getPlans: vi.fn(),
  createPlan: vi.fn(),
  editPlan: vi.fn(),
  setPlanStatus: vi.fn(),
  setPlanActivation: vi.fn(),
  setPlanActionDone: vi.fn(),
  deletePlan: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createPlansSlice, type PlansSlice } from "@/lib/store/slices/plans";
import {
  NEXT_STATUSES,
  NO_FILTER,
  bodyOf,
  contentEditable,
  coverOf,
  delayParts,
  draftChanged,
  draftChecks,
  draftOf,
  filterPlans,
  lastEvent,
  isLate,
  loadByOwner,
  missingForForce,
  nextStatuses,
  plansFor,
  progressOf,
  reviewDue,
  suits,
  summarise,
  type Plan,
  type PlanAction,
  type PlansRegisterView,
} from "@/lib/plans";
import type { RegionWatch } from "@/lib/anticipation/vigilance";
import type { Permissions } from "@/lib/permissions";

const action = (id: string, over: Partial<PlanAction> = {}): PlanAction => ({ id, text: `Action ${id}`, owner: "pco_operations", delay: 0, done: null, dueAt: null, mayDo: false, ...over });

function plan(over: Partial<Plan> = {}): Plan {
  return {
    id: "PL-001",
    name: "Plan Inondation — Bassin de l'Ourika",
    hazards: ["flood", "rain"],
    national: false,
    regions: ["Marrakech-Safi"],
    place: "Ourika",
    version: "v3.0",
    note: "",
    reviewBy: null,
    actions: [action("A-1")],
    within: true,
    status: "active",
    triggered: null,
    updatedAt: "2026-12-15T08:00:00.000Z",
    history: [{ kind: "created", at: "2026-12-15T08:00:00.000Z", by: "m.tazi", byName: "Lt-Col. A. Tazi", status: "active", version: "v3.0" }],
    ...over,
  };
}

const declenche = { since: "2026-12-15T09:00:00.000Z", by: "m.dos", byName: "Gén. R. Alaoui" };
const now = Date.parse("2026-12-15T10:00:00.000Z");
const fait = { at: "2026-12-15T09:20:00.000Z", by: "x", byName: "X" };

describe("registre des plans — lectures de l'écran", () => {
  const liste = [
    plan({ id: "PL-014", name: "ORSEC Séisme — Haut Atlas", hazards: ["quake"], triggered: declenche }),
    plan({ id: "PL-018", name: "Plan NRBC — Zone portuaire", hazards: ["nrbc"], regions: ["Casablanca-Settat"], status: "review" }),
    plan({ id: "PL-030", name: "Contingence Épidémie", hazards: ["epidemic"], national: true, regions: [], status: "draft" }),
    plan({ id: "PL-007", name: "Plan Grand Froid", hazards: ["cold"], status: "expired" }),
  ];
  const ids = (over: Partial<typeof NO_FILTER>) => filterPlans(liste, { ...NO_FILTER, ...over }).map((p) => p.id);

  it("compte par état et les plans déclenchés", () => {
    expect(summarise(liste)).toEqual({ total: 4, active: 1, triggered: 1, review: 1, draft: 1, expired: 1 });
    expect(summarise([])).toEqual({ total: 0, active: 0, triggered: 0, review: 0, draft: 0, expired: 0 });
  });

  it("filtre par état, aléa et région, et cherche sans tenir compte des accents ni de la casse", () => {
    expect(ids({ status: "review" })).toEqual(["PL-018"]);
    expect(ids({ status: "triggered" })).toEqual(["PL-014"]);
    expect(ids({ hazard: "cold" })).toEqual(["PL-007"]);
    // Un plan national couvre chaque région.
    expect(ids({ region: "Casablanca-Settat" })).toEqual(["PL-018", "PL-030"]);
    expect(ids({ query: "epidemie" })).toEqual(["PL-030"]);
    expect(ids({ query: "casablanca" })).toEqual(["PL-018"]);
    expect(ids({ query: "pl-007" })).toEqual(["PL-007"]);
    expect(ids({ status: "draft", query: "séisme" })).toEqual([]);
  });

  it("propose les passages du serveur, aucun pour un plan déclenché, ni la mise en vigueur d'un plan incomplet", () => {
    expect(nextStatuses(plan({ status: "draft" }))).toEqual(["review"]);
    expect(nextStatuses(plan({ status: "review" }))).toEqual(["active", "draft"]);
    expect(nextStatuses(plan({ status: "active" }))).toEqual(["review", "expired"]);
    expect(nextStatuses(plan({ status: "expired" }))).toEqual(["draft"]);
    expect(nextStatuses(plan({ triggered: declenche }))).toEqual([]);
    expect(nextStatuses(plan({ status: "review", actions: [] }))).toEqual(["draft"]);
    expect(missingForForce(plan({ regions: [], actions: [] }))).toEqual(["scope", "actions"]);
    expect(missingForForce(plan({ regions: [], national: true }))).toEqual([]);
    for (const [from, tos] of Object.entries(NEXT_STATUSES)) expect(tos).not.toContain(from);
  });

  it("le contenu se modifie en brouillon et en révision ; une version en vigueur est figée", () => {
    expect((["draft", "review", "active", "expired"] as const).map((status) => contentEditable({ status }))).toEqual([true, true, false, false]);
    expect(lastEvent(plan())?.kind).toBe("created");
    expect(lastEvent(plan({ history: [] }))).toBeNull();
  });

  it("la révision est due le lendemain de son jour, pour un plan en vigueur", () => {
    expect(reviewDue(plan({ reviewBy: "2026-12-14" }), "2026-12-15")).toBe(true);
    expect(reviewDue(plan({ reviewBy: "2026-12-15" }), "2026-12-15")).toBe(false);
    expect(reviewDue(plan({ reviewBy: "2026-12-14", status: "expired" }), "2026-12-15")).toBe(false);
    expect(reviewDue(plan(), "2026-12-15")).toBe(false);
  });

  it("un délai se lit dans son unité", () => {
    expect([0, 30, 60, 90, 120, 1440, 2880].map(delayParts)).toEqual([
      { n: 0, unit: "now" }, { n: 30, unit: "min" }, { n: 60, unit: "min" }, { n: 90, unit: "min" }, { n: 2, unit: "h" }, { n: 24, unit: "h" }, { n: 2, unit: "d" },
    ]);
  });
});

describe("registre des plans — ce qu'un plan déclenché demande", () => {
  const p = plan({
    triggered: declenche,
    actions: [
      action("A-4", { delay: 240, dueAt: "2026-12-15T13:00:00.000Z", owner: "coia" }),
      action("A-3", { delay: 90, dueAt: "2026-12-15T10:30:00.000Z" }),
      action("A-2", { delay: 30, dueAt: "2026-12-15T09:30:00.000Z", owner: "pct_securite" }),
      action("A-1", { done: fait, dueAt: "2026-12-15T09:00:00.000Z" }),
    ],
  });

  it("compte ce qui est fait, nomme ce qui est en retard et ce qui vient", () => {
    const g = progressOf(p, now);
    expect([g.done, g.total, g.late.map((a) => a.id), g.next?.id]).toEqual([1, 4, ["A-2"], "A-3"]);
    const fini = progressOf(plan({ actions: [action("A-1", { done: fait })] }), now);
    expect([fini.late, fini.next]).toEqual([[], null]);
  });

  it("laisse un quart d'heure à une action immédiate avant de la dire en retard", () => {
    const a = action("A-1", { delay: 0, dueAt: "2026-12-15T09:00:00.000Z" });
    const at = (t: string) => isLate(a, Date.parse(t));
    expect([at("2026-12-15T09:00:01.000Z"), at("2026-12-15T09:15:00.000Z"), at("2026-12-15T09:16:00.000Z")]).toEqual([false, false, true]);
    expect(isLate({ ...a, done: fait }, now)).toBe(false);
    expect(isLate({ ...a, dueAt: null }, now)).toBe(false);
  });

  it("dit qui doit agir, le plus en retard d'abord ; un plan qui n'est pas déclenché ne demande rien", () => {
    expect(loadByOwner([p, plan({ actions: [action("A-1", { owner: "wali" })] })], now)).toEqual([
      { owner: "pct_securite", done: 0, late: 1, left: 0 },
      { owner: "pco_operations", done: 1, late: 0, left: 1 },
      { owner: "coia", done: 0, late: 0, left: 1 },
    ]);
  });
});

describe("registre des plans — couverture et opérations", () => {
  const veille = [{ region: "Marrakech-Safi", days: [4], hazards: [{ hazard: "flood", level: 4, days: [4] }, { hazard: "wind", level: 3, days: [3] }, { hazard: "cold", level: 2, days: [2] }] }] as unknown as RegionWatch[];
  const etat = (plans: Plan[], hazard: string, region = "Marrakech-Safi") => coverOf(plans, ["Marrakech-Safi", "Souss-Massa"], veille).flat().find((c) => c.hazard === hazard && c.region === region)!;

  it("un aléa orange ou rouge sans plan en vigueur est un manque ; en jaune, non", () => {
    expect(etat([plan()], "flood")).toMatchObject({ state: "active", level: 4 });
    expect(etat([plan({ triggered: declenche })], "flood").state).toBe("triggered");
    expect(etat([plan({ status: "draft" })], "flood")).toMatchObject({ state: "missing", coming: [{ id: "PL-001" }] });
    expect(etat([plan()], "wind").state).toBe("missing");
    expect(etat([plan()], "cold").state).toBe("none");
    expect(etat([plan({ status: "draft", hazards: ["cold"] })], "cold").state).toBe("coming");
    // Une région sans vigilance lue n'a pas de niveau : rien n'y est annoncé manquant.
    expect(etat([plan()], "flood", "Souss-Massa")).toMatchObject({ state: "none", level: null });
    expect(etat([plan({ national: true, regions: [] })], "flood", "Souss-Massa").state).toBe("active");
  });

  it("propose à une opération les plans en vigueur de son aléa et de sa région, le plan déclenché d'abord", () => {
    const op = { id: "INC-1", type: "flood", region: "Marrakech-Safi" };
    const z = plan({ id: "PL-009", name: "Zzz", hazards: [], national: true, regions: [], triggered: { ...declenche, incidentId: "INC-1" } });
    expect(plansFor([plan(), plan({ id: "PL-002", status: "review" }), plan({ id: "PL-003", regions: ["Souss-Massa"] }), plan({ id: "PL-004", hazards: ["fire"] }), z], op).map((p) => p.id)).toEqual(["PL-009", "PL-001"]);
    expect(plansFor([plan()], { ...op, type: "maritime" })).toEqual([]);
    expect(suits(plan(), op)).toBe(true);
    expect(suits(plan({ hazards: [] }), op)).toBe(true);
    expect(suits(plan(), { ...op, type: "earthquake" })).toBe(false);
  });
});

describe("registre des plans — le formulaire", () => {
  it("dit ce qui manque : nom, territoire, version, actions complètes", () => {
    const d = draftOf(plan());
    expect(draftChecks(d)).toEqual({ name: true, scope: true, version: true, actions: true });
    expect(draftChecks({ ...d, name: " ", version: "", regions: [], actions: [{ key: "n", text: "Agir", owner: "", delay: 0 }] })).toEqual({ name: false, scope: false, version: false, actions: false });
    expect(draftChecks({ ...d, regions: [], national: true }).scope).toBe(true);
  });

  it("envoie des bords nettoyés, sans ligne vide ni région d'un plan national", () => {
    const d = { ...draftOf(plan()), name: " Plan ", national: true, actions: [{ key: "a", id: "A-1", text: " Agir ", owner: "coia" as const, delay: 15 }, { key: "b", text: " ", owner: "" as const, delay: 0 }] };
    expect(bodyOf(d)).toMatchObject({ name: "Plan", regions: [], actions: [{ id: "A-1", text: "Agir", owner: "coia", delay: 15 }] });
    expect(bodyOf(d)).not.toHaveProperty("reviewBy");
    expect(bodyOf({ ...d, reviewBy: "2027-01-31" })).toMatchObject({ reviewBy: "2027-01-31" });
  });

  it("n'envoie que ce qui change : ni les blancs ni l'ordre des cases cochées ne comptent", () => {
    const p = plan({ note: "Pilote : Protection civile." });
    const d = draftOf(p);
    expect(draftChanged({ ...d, name: `  ${p.name}  `, note: `${p.note}\n`, hazards: ["rain", "flood"] }, p)).toBe(false);
    expect(draftChanged({ ...d, version: "v3.1" }, p)).toBe(true);
    expect(draftChanged({ ...d, actions: d.actions.map((a) => ({ ...a, delay: 30 })) }, p)).toBe(true);
  });
});

type Etat = PlansSlice & { permissions: Permissions };

function magasin(permissions: Permissions = null) {
  return create<Etat>()((set, get, api) => ({
    permissions,
    // La tranche ne lit que `permissions` et ses propres champs.
    ...createPlansSlice(set as never, get as never, api as never),
  }));
}

function registre(over: Partial<PlansRegisterView> = {}): PlansRegisterView {
  return { plans: [], canCreate: true, canEdit: true, canEnforce: true, canCommand: true, canDelete: false, ...over };
}

const ok = (data: PlansRegisterView) => ({ data, response: new Response(null, { status: 200 }) });
const refus = (status: number, message?: string) => ({ data: undefined, error: message ? { message } : undefined, response: new Response(null, { status }) });
const nouveau = bodyOf({ ...draftOf(plan()), name: "Plan Canicule", hazards: ["heat"], national: true, regions: [], version: "v1" });

beforeEach(() => {
  for (const f of Object.values(serveur)) f.mockReset();
});

describe("registre des plans — la tranche du magasin", () => {
  it("droits inconnus : on attend ; rôle sans plans:view : aucune requête", async () => {
    const attente = magasin(null);
    await attente.getState().loadPlans();
    expect(attente.getState().plansStatus).toBe("idle");
    const sans = magasin(["damage:view"]);
    await sans.getState().loadPlans();
    expect(sans.getState().plansStatus).toBe("denied");
    expect(serveur.getPlans).not.toHaveBeenCalled();
  });

  it("lit le registre ; un serveur muet garde le dernier registre affiché", async () => {
    const s = magasin(["plans:view"]);
    serveur.getPlans.mockResolvedValueOnce(ok(registre({ plans: [plan()] })));
    await s.getState().loadPlans();
    expect(s.getState().plansStatus).toBe("ready");
    serveur.getPlans.mockRejectedValueOnce(new Error("réseau"));
    await s.getState().loadPlans();
    expect(s.getState().plansStatus).toBe("ready");
    expect(s.getState().plansRegister?.plans).toHaveLength(1);
  });

  it("un geste abouti remplace le registre ; un refus dit pourquoi", async () => {
    const s = magasin(["plans:view", "plans:create", "plans:update"]);
    serveur.createPlan.mockResolvedValueOnce(ok(registre({ plans: [plan({ id: "PL-031" })] })));
    expect(await s.getState().createPlan(nouveau)).toEqual({ ok: true });
    expect(s.getState().plansRegister?.plans[0].id).toBe("PL-031");
    serveur.createPlan.mockResolvedValueOnce(refus(400));
    expect(await s.getState().createPlan(nouveau)).toEqual({ ok: false, reason: "invalid" });
    serveur.setPlanActivation.mockResolvedValueOnce(refus(403));
    expect(await s.getState().setPlanActivation("PL-031", true)).toEqual({ ok: false, reason: "denied" });
    serveur.deletePlan.mockRejectedValueOnce(new Error("réseau"));
    expect(await s.getState().deletePlan("PL-031")).toEqual({ ok: false, reason: "network" });
    expect(serveur.setPlanActivation).toHaveBeenCalledWith("PL-031", true, undefined);
    // Le motif du serveur, quand il en écrit un, est rendu tel quel.
    serveur.setPlanActionDone.mockResolvedValueOnce(refus(403, "Cette action revient à une autre fonction."));
    expect(await s.getState().setPlanActionDone("PL-031", "A-1", true)).toEqual({ ok: false, reason: "denied", message: "Cette action revient à une autre fonction." });
    expect(s.getState().plansRegister?.plans[0].id).toBe("PL-031");
  });

  it("un plan changé (409) ou retiré (404) ailleurs fait relire le registre", async () => {
    const s = magasin(["plans:view", "plans:update"]);
    serveur.getPlans.mockResolvedValue(ok(registre()));
    serveur.setPlanStatus.mockResolvedValueOnce(refus(409));
    expect(await s.getState().setPlanStatus("PL-001", "review")).toEqual({ ok: false, reason: "conflict" });
    await vi.waitFor(() => expect(serveur.getPlans).toHaveBeenCalledTimes(1));
    serveur.editPlan.mockResolvedValueOnce(refus(404));
    expect(await s.getState().editPlan("PL-001", nouveau)).toEqual({ ok: false, reason: "missing" });
    await vi.waitFor(() => expect(serveur.getPlans).toHaveBeenCalledTimes(2));
  });

  it("une lecture partie avant un geste ne ramène pas l'état d'avant", async () => {
    const s = magasin(["plans:view", "plans:create"]);
    let rendre: (v: unknown) => void = () => {};
    serveur.getPlans.mockReturnValueOnce(new Promise((r) => (rendre = r)));
    const lecture = s.getState().loadPlans();
    serveur.createPlan.mockResolvedValueOnce(ok(registre({ plans: [plan({ id: "PL-032" })] })));
    await s.getState().createPlan(nouveau);
    rendre(ok(registre()));
    await lecture;
    expect(s.getState().plansRegister?.plans.map((p) => p.id)).toEqual(["PL-032"]);
  });
});
