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

import { closedNeeds, createdNeedId, lastReopen, alertedWho, firstLevel, levelsOf, outcomeOf, queueOf, type DispatchBoardView, type DispatchNeed } from "@/lib/data/dispatch";
import { createDispatchSlice, type DispatchSlice } from "@/lib/store/slices/dispatch";
import type { Permissions } from "@/lib/permissions";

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
    settleNote: "",
    level: "far",
    since: "2026-12-15T08:00:00.000Z",
    alertedAt: null,
    alertAt: "2026-12-15T08:15:00.000Z",
    cell: "medical",
    canAnswer: true,
    canWithdraw: false,
    canServe: true,
    forwardTo: "coia",
    createdAt: "2026-12-15T08:00:00.000Z",
    by: "y.tazi",
    byName: "Cne. Y. Tazi",
    updatedAt: "2026-12-15T08:00:00.000Z",
    history: [{ kind: "created", at: "2026-12-15T08:00:00.000Z", by: "y.tazi", byName: "Cne. Y. Tazi", level: "pct" }],
    incidentType: "earthquake",
    ...over,
  };
}

const INCIDENTS = [
  { id: "INC-1", ll: [-8.25, 31.22] as [number, number], type: "earthquake" },
  { id: "INC-2", ll: [-7.79, 31.32] as [number, number], type: "flood" },
];

describe("file du bureau — lectures pures", () => {
  it("les besoins qui attendent, dans l'ordre du serveur ; ceux qui sont sortis n'y sont pas", () => {
    const entity = { kind: "shelter" as const, id: "AB-01", name: "Abri Talat" };
    const needs = [besoin(), besoin({ id: "REQ-2", status: "served" }), besoin({ id: "REQ-3", urgency: "medium", kind: "shelter", entity })];
    const queue = queueOf(needs, INCIDENTS);
    expect(queue.map((q) => q.id)).toEqual(["REQ-1", "REQ-3"]);
    // Une demande faite pour une entité dit laquelle ; un besoin inscrit par la conduite n'en a pas.
    expect(queue.map((q) => q.entity)).toEqual([undefined, "Abri Talat"]);
    expect(queue[1]).toMatchObject({ kind: "shelter", urgency: "medium", type: "earthquake", target: [-8.25, 31.22] });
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

describe("le parcours d'une demande (ADR 0045)", () => {
  const at = "2026-12-15T09:00:00.000Z";
  const geste = (kind: DispatchNeed["history"][number]["kind"], level?: DispatchNeed["level"], by = "t.mansouri") => ({ kind, at, by, byName: "", ...(level ? { level } : {}) });

  it("les niveaux passés, le dernier étant celui où elle attend", () => {
    const n = besoin({ history: [...besoin().history, geste("forwarded", "far"), geste("alerted", "coia")] });
    expect(levelsOf(n)).toEqual(["pct", "far"]);
    // Une demande d'avant les niveaux n'a que celui du moment.
    expect(levelsOf(besoin({ history: [geste("created")] }))).toEqual(["far"]);
  });

  it("qui est alerté faute de réponse : le niveau au-dessus, l'État-major général au-dessus du sommet", () => {
    expect(alertedWho(besoin())).toBeNull();
    expect(alertedWho(besoin({ alertedAt: at, history: [geste("alerted", "coia")] }))).toBe("coia");
    expect(alertedWho(besoin({ level: "coia", alertedAt: at, history: [geste("alerted", "coia")] }))).toBe("top");
  });

  it("refusée par un autre, ou retirée par son auteur", () => {
    expect(outcomeOf(besoin({ status: "cancelled", history: [geste("cancelled")] }))).toBe("refused");
    expect(outcomeOf(besoin({ status: "cancelled", history: [geste("cancelled", undefined, "y.tazi")] }))).toBe("withdrawn");
    expect(outcomeOf(besoin({ status: "settled" }))).toBe("settled");
  });

  it("à qui ira une demande, dit avant de l'envoyer", () => {
    const complet = { command: { far: {}, tactical: [{}] } };
    expect(firstLevel("entity", "military", complet)).toBe("pct");
    expect(firstLevel("entity", "military", { command: { far: {} } })).toBe("far");
    expect(firstLevel("command", "military", complet)).toBe("far");
    expect(firstLevel("command", "military", { command: { far: { ended: {} }, tactical: [{}] } })).toBe("coia");
    expect(firstLevel("entity", "civil", complet)).toBe("pco");
    expect(firstLevel("entity", "military", complet, true)).toBe("hospital");
  });

  it("la file met d'abord ce qui attend une réponse de ce compte", () => {
    const ailleurs = besoin({ id: "REQ-9", canAnswer: false, canServe: false, alertedAt: at });
    expect(queueOf([ailleurs, besoin()], INCIDENTS).map((q) => [q.id, q.mine, q.late])).toEqual([["REQ-1", true, false], ["REQ-9", false, true]]);
  });
});
