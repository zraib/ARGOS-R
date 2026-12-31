import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// File du répartiteur côté poste : les lectures pures de l'écran, et la
// tranche du magasin contre un serveur simulé.
//
// Tenus ici : la file du bureau mêle les demandes du terrain et les besoins
// qui attendent, sans ceux qui sont sortis ; un besoin revenu dit pourquoi ;
// la tranche ne lit rien tant que les droits sont inconnus ni pour un rôle
// qui ne lit pas la file ; un geste remplace la file du magasin ; servir un
// besoin relit les engagements ; un refus dit pourquoi.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getDispatchNeeds: vi.fn(),
  createDispatchNeed: vi.fn(),
  serveDispatchNeed: vi.fn(),
  cancelDispatchNeed: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { closedNeeds, createdNeedId, crossesSides, lastReopen, mayAnswer, queueOf, type DispatchBoardView, type DispatchNeed } from "@/lib/data/dispatch";
import { createDispatchSlice, type DispatchSlice } from "@/lib/store/slices/dispatch";
import type { Permissions } from "@/lib/permissions";
import type { Mission } from "@/lib/types";

function besoin(over: Partial<DispatchNeed> = {}): DispatchNeed {
  return {
    id: "REQ-1",
    kind: "evac",
    from: "military",
    to: "military",
    urgency: "urgent",
    label: "Évacuation de 6 blessés",
    incidentId: "INC-1",
    target: [-8.25, 31.22],
    status: "open",
    served: null,
    cancelNote: "",
    createdAt: "2026-12-15T08:00:00.000Z",
    by: "y.tazi",
    byName: "Cne. Y. Tazi",
    updatedAt: "2026-12-15T08:00:00.000Z",
    history: [{ kind: "created", at: "2026-12-15T08:00:00.000Z", by: "y.tazi", byName: "Cne. Y. Tazi" }],
    incidentType: "earthquake",
    ...over,
  };
}

function demande(over: Partial<Mission> = {}): Mission {
  return {
    id: "M-0007",
    kind: "resource_request",
    incidentId: "INC-2",
    label: "Citerne d'eau — abri Talat",
    from: { role: "resp_shelter", entity: "S1" },
    to: { role: "pct_chef" },
    state: "issued",
    milestones: [],
    payload: { kind: "resource_request", capability: "eau", urgency: "high" },
    issuedAt: "2026-12-15T07:00:00.000Z",
    updatedAt: "2026-12-15T07:00:00.000Z",
    ...over,
  } as Mission;
}

const INCIDENTS = [
  { id: "INC-1", ll: [-8.25, 31.22] as [number, number], type: "earthquake" },
  { id: "INC-2", ll: [-7.79, 31.32] as [number, number], type: "flood" },
];

describe("file du bureau — lectures pures", () => {
  it("les demandes du terrain d'abord, puis les besoins qui attendent ; ceux qui sont sortis n'y sont pas", () => {
    const needs = [besoin(), besoin({ id: "REQ-2", status: "served" }), besoin({ id: "REQ-3", urgency: "medium", kind: "shelter" })];
    const queue = queueOf(needs, [demande()], INCIDENTS);
    expect(queue.map((q) => [q.id, q.source])).toEqual([
      ["M-0007", "request"],
      ["REQ-1", "need"],
      ["REQ-3", "need"],
    ]);
    // Une demande prend le point et la nature de son incident ; « high » devient « urgent ».
    expect(queue[0]).toMatchObject({ kind: "logistics", target: [-7.79, 31.32], type: "flood", urgency: "urgent" });
    expect(queue[2]).toMatchObject({ kind: "shelter", urgency: "medium", type: "earthquake", target: [-8.25, 31.22] });
  });

  it("les besoins sortis de la file, et le besoin que le serveur vient d'ajouter", () => {
    const needs = [besoin(), besoin({ id: "REQ-2", status: "served" }), besoin({ id: "REQ-3", status: "cancelled" })];
    expect(closedNeeds(needs).map((n) => n.id)).toEqual(["REQ-2", "REQ-3"]);
    expect(createdNeedId(needs.slice(0, 2), needs)).toBe("REQ-3");
    expect(createdNeedId(needs, needs)).toBeNull();
  });

  it("un besoin revenu dans la file dit pourquoi, tant qu'il n'est pas servi de nouveau", () => {
    const retour = { kind: "reopened" as const, at: "2026-12-15T09:00:00.000Z", by: "s.bennani", byName: "", unitId: "U2", missionId: "M-1", cause: "declined" as const };
    const servi = { kind: "served" as const, at: "2026-12-15T08:30:00.000Z", by: "y.tazi", byName: "", unitId: "U2", missionId: "M-1" };
    const n = besoin({ history: [...besoin().history, servi, retour] });
    expect(lastReopen(n)).toEqual(retour);
    expect(lastReopen(besoin())).toBeNull();
    expect(lastReopen(besoin({ history: [...n.history, { ...servi, missionId: "M-2" }] }))).toBeNull();
  });
});

type Etat = DispatchSlice & { permissions: Permissions; loadMissions: () => Promise<void>; loadDomain: () => Promise<void> };

function magasin(permissions: Permissions = null) {
  const loadMissions = vi.fn(async () => {});
  const loadDomain = vi.fn(async () => {});
  const store = create<Etat>()((set, get, api) => ({
    permissions,
    loadMissions,
    loadDomain,
    // La tranche ne lit que `permissions`, ses propres champs et ces deux relectures.
    ...createDispatchSlice(set as never, get as never, api as never),
  }));
  return { store, loadMissions };
}

function file(over: Partial<DispatchBoardView> = {}): DispatchBoardView {
  return { needs: [besoin()], canCreate: true, canEdit: true, canEngage: true, ...over };
}

const ok = (data: DispatchBoardView) => ({ data, response: new Response(null, { status: 200 }) });
const ko = (status: number, message?: string) => ({ error: message ? { message } : undefined, response: new Response(null, { status }) });

describe("file du répartiteur — tranche du magasin", () => {
  beforeEach(() => {
    for (const f of Object.values(serveur)) f.mockReset();
  });

  it("pas de requête tant que les droits sont inconnus, ni pour un rôle qui ne lit pas la file", async () => {
    const inconnu = magasin(null).store;
    await inconnu.getState().loadDispatch();
    expect(serveur.getDispatchNeeds).not.toHaveBeenCalled();
    const refuse = magasin(["incidents:view"]).store;
    await refuse.getState().loadDispatch();
    expect(serveur.getDispatchNeeds).not.toHaveBeenCalled();
    expect(refuse.getState().dispatchStatus).toBe("denied");
  });

  it("lit la file ; un serveur muet laisse la dernière file affichée", async () => {
    const { store } = magasin(["dispatch:view"]);
    serveur.getDispatchNeeds.mockResolvedValueOnce(ok(file()));
    await store.getState().loadDispatch();
    expect(store.getState()).toMatchObject({ dispatchStatus: "ready", dispatchBoard: { needs: [{ id: "REQ-1" }] } });
    serveur.getDispatchNeeds.mockResolvedValueOnce(ko(502));
    await store.getState().loadDispatch();
    expect(store.getState()).toMatchObject({ dispatchStatus: "ready", dispatchBoard: { needs: [{ id: "REQ-1" }] } });
  });

  it("inscrire rend l'identifiant du besoin ajouté ; servir relit les engagements ; un refus dit pourquoi", async () => {
    const { store, loadMissions } = magasin(["dispatch:view", "dispatch:create", "dispatch:update"]);
    serveur.getDispatchNeeds.mockResolvedValue(ok(file()));
    await store.getState().loadDispatch();

    serveur.createDispatchNeed.mockResolvedValueOnce(ok(file({ needs: [besoin(), besoin({ id: "REQ-2" })] })));
    expect(await store.getState().createNeed({ kind: "evac", urgency: "urgent", label: "x", incidentId: "INC-1", to: "military" })).toEqual({ ok: true, id: "REQ-2" });

    serveur.serveDispatchNeed.mockResolvedValueOnce(ok(file({ needs: [besoin({ status: "served" })] })));
    expect(await store.getState().serveNeed("REQ-1", { unitId: "U2", reason: "La plus proche", etaMin: 30 })).toEqual({ ok: true });
    expect(serveur.serveDispatchNeed).toHaveBeenCalledWith("REQ-1", { unitId: "U2", reason: "La plus proche", etaMin: 30 });
    expect(loadMissions).toHaveBeenCalledTimes(1);
    expect(store.getState().dispatchBoard?.needs[0].status).toBe("served");

    serveur.serveDispatchNeed.mockResolvedValueOnce(ko(409, "L'unité U2 est déjà engagée."));
    expect(await store.getState().serveNeed("REQ-1", { unitId: "U2", reason: "x" })).toEqual({ ok: false, reason: "conflict", message: "L'unité U2 est déjà engagée." });
    // Un conflit fait relire la file ; pas de relecture des engagements.
    expect(loadMissions).toHaveBeenCalledTimes(1);

    serveur.cancelDispatchNeed.mockResolvedValueOnce(ko(400));
    expect(await store.getState().cancelNeed("REQ-1", " ")).toMatchObject({ ok: false, reason: "invalid" });
    serveur.cancelDispatchNeed.mockRejectedValueOnce(new Error("hors ligne"));
    expect(await store.getState().cancelNeed("REQ-1", "Doublon")).toEqual({ ok: false, reason: "network" });
  });
});

describe("d'un côté à l'autre", () => {
  it("la file garde qui demande et à qui ; une demande du terrain ne le dit pas", () => {
    const [field, need] = queueOf([besoin({ from: "civil", to: "military" })], [demande()], []);
    expect(crossesSides(need)).toBe(true);
    expect(crossesSides(field)).toBe(false);
    expect(crossesSides({ from: "civil", to: "civil" })).toBe(false);
  });

  it("on retire le sien ; on refuse celui d'un autre s'il vient de son côté ou lui est adressé", () => {
    const pco = { matricule: "a.naciri", side: "civil" as const, canEdit: true };
    expect(mayAnswer(besoin({ by: "a.naciri", from: "civil", to: "military" }), { ...pco, canEdit: false })).toBe(true);
    expect(mayAnswer(besoin({ from: "military", to: "civil" }), pco)).toBe(true);
    expect(mayAnswer(besoin({ from: "military", to: "military" }), pco)).toBe(false);
    expect(mayAnswer(besoin({ from: "military", to: "civil" }), { ...pco, canEdit: false })).toBe(false);
  });
});
