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
  deletePlan: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createPlansSlice, type PlansSlice } from "@/lib/store/slices/plans";
import {
  NEXT_STATUSES,
  contentEditable,
  distinct,
  draftChanged,
  draftOf,
  draftReady,
  filterPlans,
  lastEvent,
  nextStatuses,
  summarise,
  type Plan,
  type PlansRegisterView,
} from "@/lib/plans";
import type { Permissions } from "@/lib/permissions";

function plan(over: Partial<Plan> = {}): Plan {
  return {
    id: "PL-001",
    name: "Plan Inondation — Bassin de l'Ourika",
    type: "Risque",
    zone: "Marrakech-Safi",
    version: "v3.0",
    note: "",
    status: "active",
    triggered: null,
    updatedAt: "2026-12-15T08:00:00.000Z",
    history: [{ kind: "created", at: "2026-12-15T08:00:00.000Z", by: "m.tazi", byName: "Lt-Col. A. Tazi", status: "active", version: "v3.0" }],
    ...over,
  };
}

const declenche = { since: "2026-12-15T09:00:00.000Z", by: "m.dos", byName: "Gén. R. Alaoui" };

describe("registre des plans — lectures de l'écran", () => {
  const liste = [
    plan({ id: "PL-014", name: "ORSEC Séisme — Haut Atlas", type: "ORSEC / Risque", triggered: declenche }),
    plan({ id: "PL-018", name: "Plan NRBC — Zone portuaire", zone: "Casablanca-Settat", status: "review" }),
    plan({ id: "PL-030", name: "Contingence Épidémie — Sud", type: "Contingence", status: "draft" }),
    plan({ id: "PL-007", name: "Plan Grand Froid", status: "expired" }),
  ];

  it("compte par état et les plans déclenchés", () => {
    expect(summarise(liste)).toEqual({ total: 4, active: 1, triggered: 1, review: 1, draft: 1, expired: 1 });
    expect(summarise([])).toEqual({ total: 0, active: 0, triggered: 0, review: 0, draft: 0, expired: 0 });
  });

  it("filtre par état et cherche sans tenir compte des accents ni de la casse", () => {
    expect(filterPlans(liste, "review", "").map((p) => p.id)).toEqual(["PL-018"]);
    expect(filterPlans(liste, "all", "epidemie").map((p) => p.id)).toEqual(["PL-030"]);
    expect(filterPlans(liste, "all", "casablanca").map((p) => p.id)).toEqual(["PL-018"]);
    expect(filterPlans(liste, "all", "pl-007").map((p) => p.id)).toEqual(["PL-007"]);
    expect(filterPlans(liste, "draft", "séisme")).toEqual([]);
  });

  it("propose les passages du serveur, aucun pour un plan déclenché", () => {
    expect(nextStatuses(plan({ status: "draft" }))).toEqual(["review"]);
    expect(nextStatuses(plan({ status: "review" }))).toEqual(["active", "draft"]);
    expect(nextStatuses(plan({ status: "active" }))).toEqual(["review", "expired"]);
    expect(nextStatuses(plan({ status: "expired" }))).toEqual(["draft"]);
    expect(nextStatuses(plan({ triggered: declenche }))).toEqual([]);
    for (const [from, tos] of Object.entries(NEXT_STATUSES)) expect(tos).not.toContain(from);
  });

  it("le contenu se modifie en brouillon et en révision ; une version en vigueur est figée", () => {
    expect(contentEditable({ status: "draft" })).toBe(true);
    expect(contentEditable({ status: "review" })).toBe(true);
    expect(contentEditable({ status: "active" })).toBe(false);
    expect(contentEditable({ status: "expired" })).toBe(false);
  });

  it("un formulaire n'est prêt que rempli, et n'est envoyé que s'il change quelque chose", () => {
    const p = plan({ note: "Pilote : Protection civile." });
    const d = draftOf(p);
    expect(draftReady(d)).toBe(true);
    expect(draftReady({ ...d, version: "  " })).toBe(false);
    expect(draftReady({ ...d, version: "v".repeat(21) })).toBe(false);
    // Les blancs que le serveur retire ne comptent pas comme un changement.
    expect(draftChanged({ ...d, name: `  ${p.name}  `, note: `${p.note}\n` }, p)).toBe(false);
    expect(draftChanged({ ...d, version: "v3.1" }, p)).toBe(true);
  });

  it("dernier geste ; types et zones proposés sans doublon", () => {
    expect(lastEvent(plan())?.kind).toBe("created");
    expect(lastEvent(plan({ history: [] }))).toBeNull();
    expect(distinct(["Risque", " risque ", "Contingence", ""])).toEqual(["Contingence", "Risque"]);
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
const refus = (status: number) => ({ data: undefined, response: new Response(null, { status }) });
const nouveau = { name: "Plan Canicule", type: "Risque", zone: "National", version: "v1" };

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
    expect(serveur.setPlanActivation).toHaveBeenCalledWith("PL-031", true);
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
