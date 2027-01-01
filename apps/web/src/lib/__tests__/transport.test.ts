import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Mouvements de transport côté poste : les lectures pures de l'écran, et la
// tranche du magasin contre un serveur simulé.
//
// Tenus ici : une saisie se vérifie avant l'envoi et ne part qu'avec ce qui a
// changé (jamais la durée d'un mouvement parti) ; un lieu connu donne sa
// position ; un point de situation exige au moins une chose ; la carte ne
// montre que les mouvements en route qui ont une position ; la tranche ne lit
// rien tant que les droits sont inconnus ni pour un rôle sans `dispatch:view` ;
// un geste remplace le tableau ET la liste de la carte ; un refus dit pourquoi.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getTransportMovements: vi.fn(),
  createTransportMovement: vi.fn(),
  updateTransportMovement: vi.fn(),
  departTransportMovement: vi.fn(),
  reportTransportMovement: vi.fn(),
  arriveTransportMovement: vi.fn(),
  cancelTransportMovement: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import {
  createdMovementId,
  knownPlaces,
  matchPlace,
  convoysOn,
  movementChanges,
  roadTrouble,
  movementDraftOf,
  movementProblem,
  newMovementBody,
  onTheRoad,
  readDuration,
  reportBody,
  reportDraftOf,
  shownByConvoy,
  splitMinutes,
  splitMovements,
  type TransportBoardView,
  type TransportMovement,
} from "@/lib/transport";
import { createTransportSlice, type TransportSlice } from "@/lib/store/slices/transport";
import type { Permissions } from "@/lib/permissions";

const RABAT = { label: "Rabat", ll: [-6.84, 34.02] as [number, number] };
const MARRAKECH = { label: "Marrakech", ll: [-8.01, 31.63] as [number, number] };

function mouvement(over: Partial<TransportMovement> = {}): TransportMovement {
  return {
    id: "TR-1",
    incidentId: "INC-2616",
    incidentTitle: "Séisme Al Haouz",
    kind: "logistics",
    label: "Convoi LOG-1",
    means: "",
    vehicleIds: ["VH-9"],
    vehicles: [{ id: "VH-9", plate: "21-0517", kind: "truck", unitName: "1er RIM", found: true }],
    origin: RABAT,
    destination: MARRAKECH,
    cargo: "Eau",
    note: "",
    durationMin: 330,
    status: "planned",
    departAt: null,
    plannedEtaAt: null,
    etaAt: null,
    arrivedAt: null,
    cancelledAt: null,
    cancelNote: "",
    lastReport: null,
    createdAt: "2026-12-15T08:00:00.000Z",
    updatedAt: "2026-12-15T08:00:00.000Z",
    history: [{ kind: "created", at: "2026-12-15T08:00:00.000Z", by: "y.tazi", byName: "Lt-Col. S. Tahiri" }],
    progress: 0,
    progressBasis: "none",
    etaMin: 330,
    delayMin: 0,
    overdue: false,
    position: null,
    road: [],
    bars: [],
    canConduct: true,
    canReceive: true,
    discreet: false,
    ...over,
  };
}

describe("mouvements de transport — lectures pures", () => {
  it("durées : heures et minutes, dans les deux sens", () => {
    expect(readDuration("5", "30")).toBe(330);
    expect(readDuration("", "45")).toBe(45);
    expect(readDuration("2", "")).toBe(120);
    expect(readDuration("2,5", "")).toBeNull();
    expect(splitMinutes(330)).toEqual({ h: 5, m: 30 });
    expect(splitMinutes(-3)).toEqual({ h: 0, m: 0 });
  });

  it("lieux connus : incidents, hôpitaux, unités puis villes, un nom une fois ; un nom exact donne sa position", () => {
    const places = knownPlaces({
      incidents: [{ titre: "Séisme Al Haouz", ll: [-8.4, 31.1] }],
      hospitals: [{ nom: "CHU Mohammed VI", ll: [-8.02, 31.64] }],
      cities: [{ v: "Marrakech", ll: [-8.01, 31.63] }, { v: "marrakech", ll: [0, 0] }],
    });
    expect(places.map((p) => p.label)).toEqual(["Séisme Al Haouz", "CHU Mohammed VI", "Marrakech"]);
    expect(matchPlace(places, "  chu mohammed vi ")?.ll).toEqual([-8.02, 31.64]);
    expect(matchPlace(places, "Nulle part")).toBeUndefined();
  });

  it("les véhicules que leur convoi montre : seulement s'il roule à la position d'un traceur", () => {
    const at = (source: "tracker" | "report") => ({ ll: MARRAKECH.ll, at: "2026-12-15T08:00:00.000Z", source });
    expect([...shownByConvoy([mouvement({ status: "en_route", position: at("tracker") })])]).toEqual([["VH-9", MARRAKECH.ll]]);
    expect(shownByConvoy([mouvement({ status: "en_route", position: at("report") }), mouvement({ status: "arrived", position: at("tracker") })]).size).toBe(0);
  });

  it("une saisie se vérifie avant l'envoi ; ce qui part est nettoyé", () => {
    const vide = movementDraftOf(undefined, "INC-2616");
    expect(movementProblem(vide)).toBe("required");
    const d = { ...vide, label: "  Convoi   LOG-1 ", origin: { label: "Rabat", lat: "34,02", lon: "-6.84" }, destination: { label: "Marrakech", lat: "31.63", lon: "-8.01" }, hours: "5", minutes: "30" };
    expect(movementProblem(d)).toBeNull();
    expect(movementProblem({ ...d, origin: { ...d.origin, lat: "95" } })).toBe("position");
    expect(movementProblem({ ...d, hours: "0", minutes: "0" })).toBe("duration");
    expect(movementProblem({ ...d, hours: "200" })).toBe("duration");
    expect(movementProblem({ ...d, cargo: "x".repeat(161) })).toBe("too_long");
    expect(newMovementBody(d, true)).toEqual({
      incidentId: "INC-2616",
      kind: "logistics",
      label: "Convoi LOG-1",
      means: "",
      vehicleIds: [],
      origin: { label: "Rabat", ll: [-6.84, 34.02] },
      destination: { label: "Marrakech", ll: [-8.01, 31.63] },
      durationMin: 330,
      cargo: "",
      note: "",
      depart: true,
    });
    expect(newMovementBody(d, false)).not.toHaveProperty("depart");
  });

  it("une modification n'envoie que ce qui a changé ; jamais la durée d'un mouvement parti", () => {
    const m = mouvement();
    expect(movementChanges(movementDraftOf(m), m)).toEqual({});
    const d = { ...movementDraftOf(m), cargo: "Eau, 20 000 L", vehicleIds: [], hours: "6", minutes: "0" };
    expect(movementChanges(d, m)).toEqual({ cargo: "Eau, 20 000 L", vehicleIds: [], durationMin: 360 });
    expect(movementChanges(d, mouvement({ status: "en_route" }))).toEqual({ cargo: "Eau, 20 000 L", vehicleIds: [] });
    const ailleurs = { ...movementDraftOf(m), destination: { label: "Amizmiz", lat: "31.22", lon: "-8.25" } };
    expect(movementChanges(ailleurs, m)).toEqual({ destination: { label: "Amizmiz", ll: [-8.25, 31.22] } });
  });

  it("l'itinéraire suivi part avec la saisie ; effacé depuis, il ne se renvoie pas (ADR 0073)", () => {
    const m = mouvement({ routeId: "TRC-3", route: { id: "TRC-3", name: "Accès par Asni", state: "active" } });
    expect(movementChanges(movementDraftOf(m), m)).toEqual({});
    expect(movementChanges({ ...movementDraftOf(m), routeId: "" }, m)).toEqual({ routeId: "" });
    expect(movementChanges({ ...movementDraftOf(mouvement()), routeId: "TRC-3" }, mouvement())).toEqual({ routeId: "TRC-3" });
    const efface = mouvement({ routeId: "TRC-3" });
    expect(movementDraftOf(efface).routeId).toBe("");
    expect(movementChanges(movementDraftOf(efface), efface)).toEqual({});
  });

  it("une route barrée se distingue de celle qui le sera, et de l'itinéraire fermé ; arrivé, il n'a plus rien devant lui", () => {
    const pont = { id: "TRC-8", name: "Pont", kind: "roadblock" as const, state: "active" as const };
    const versant = { id: "TRC-9", name: "Versant", kind: "perimeter" as const, state: "planned" as const };
    const route = { id: "TRC-3", name: "Accès par Asni", state: "active" as const };
    const m = mouvement({ status: "en_route", route, bars: [pont, versant] });
    expect(roadTrouble(m)).toEqual({ lifted: false, now: ["Pont"], soon: ["Versant"] });
    expect(roadTrouble(mouvement({ route: { ...route, state: "lifted" } }))).toEqual({ lifted: true, now: [], soon: [] });
    const arrive = mouvement({ id: "TR-2", status: "arrived", route, bars: [pont] });
    expect(roadTrouble(arrive)).toEqual({ lifted: false, now: [], soon: [] });
    expect(convoysOn("TRC-3", [m, arrive]).map((x) => x.id)).toEqual(["TR-1"]);
    expect(convoysOn("TRC-8", [m, arrive]).map((x) => x.id)).toEqual(["TR-1"]);
    expect(convoysOn("TRC-7", [m, arrive])).toEqual([]);
  });

  it("un point de situation part de la position du moment et du temps restant ; il exige au moins une chose", () => {
    const m = mouvement({ status: "en_route", etaMin: 95, position: { ll: [-7.4, 32.8], at: "2026-12-15T09:00:00.000Z", source: "estimate" } });
    const d = reportDraftOf(m);
    expect(d).toEqual({ lat: "32.8", lon: "-7.4", hours: "1", minutes: "35", note: "" });
    expect(reportBody(d)).toEqual({ body: { ll: [-7.4, 32.8], etaMin: 95 } });
    expect(reportBody({ lat: "", lon: "", hours: "", minutes: "", note: "  " })).toEqual({ problem: "empty" });
    expect(reportBody({ lat: "", lon: "", hours: "", minutes: "", note: "Col franchi" })).toEqual({ body: { note: "Col franchi" } });
    expect(reportBody({ ...d, lon: "abc" })).toEqual({ problem: "position" });
  });

  it("à suivre ou terminés ; la carte ne montre que les mouvements en route qui ont une position", () => {
    const pos = { ll: [-7.4, 32.8] as [number, number], at: "2026-12-15T09:00:00.000Z", source: "report" as const };
    const list = [
      mouvement({ id: "TR-1", status: "en_route", position: pos }),
      mouvement({ id: "TR-2", status: "planned" }),
      mouvement({ id: "TR-3", status: "arrived" }),
      mouvement({ id: "TR-4", status: "cancelled" }),
      mouvement({ id: "TR-5", status: "en_route", position: null }),
    ];
    const { open, closed } = splitMovements(list);
    expect(open.map((m) => m.id)).toEqual(["TR-1", "TR-2", "TR-5"]);
    expect(closed.map((m) => m.id)).toEqual(["TR-3", "TR-4"]);
    expect(onTheRoad(list).map((m) => m.id)).toEqual(["TR-1"]);
    expect(createdMovementId(list.slice(0, 2), list)).toBe("TR-3");
    expect(createdMovementId(list, list)).toBeNull();
  });
});

type Etat = TransportSlice & { permissions: Permissions; movements: TransportMovement[] };

function magasin(permissions: Permissions = null) {
  return create<Etat>()((set, get, api) => ({
    permissions,
    movements: [],
    // La tranche ne lit que `permissions` et ses propres champs ; elle écrit aussi `movements`.
    ...createTransportSlice(set as never, get as never, api as never),
  }));
}

function tableau(over: Partial<TransportBoardView> = {}): TransportBoardView {
  return { movements: [mouvement()], canCreate: true, canEdit: true, fleet: [], ...over };
}

const ok = (data: TransportBoardView) => ({ data, response: new Response(null, { status: 200 }) });
const ko = (status: number, message?: unknown) => ({ error: message ? { message } : undefined, response: new Response(null, { status }) });

describe("mouvements de transport — tranche du magasin", () => {
  beforeEach(() => {
    for (const f of Object.values(serveur)) f.mockReset();
  });

  it("pas de requête tant que les droits sont inconnus, ni pour un rôle sans `dispatch:view`", async () => {
    const inconnu = magasin(null);
    await inconnu.getState().loadTransport();
    expect(serveur.getTransportMovements).not.toHaveBeenCalled();
    const refuse = magasin(["incidents:view"]);
    refuse.setState({ movements: [mouvement()] });
    await refuse.getState().loadTransport();
    expect(serveur.getTransportMovements).not.toHaveBeenCalled();
    expect(refuse.getState()).toMatchObject({ transportStatus: "denied", transportBoard: null, movements: [] });
  });

  it("lit le tableau et la liste de la carte ; un serveur muet laisse les derniers mouvements", async () => {
    const store = magasin(["dispatch:view"]);
    serveur.getTransportMovements.mockResolvedValueOnce(ok(tableau()));
    await store.getState().loadTransport();
    expect(store.getState()).toMatchObject({ transportStatus: "ready", transportBoard: { movements: [{ id: "TR-1" }] }, movements: [{ id: "TR-1" }] });
    serveur.getTransportMovements.mockResolvedValueOnce(ko(502));
    await store.getState().loadTransport();
    expect(store.getState()).toMatchObject({ transportStatus: "ready", movements: [{ id: "TR-1" }] });
  });

  it("un geste remplace le tableau ; inscrire rend l'identifiant ; un refus dit pourquoi et relit", async () => {
    const store = magasin(["dispatch:view", "dispatch:create", "dispatch:update"]);
    serveur.getTransportMovements.mockResolvedValue(ok(tableau()));
    await store.getState().loadTransport();

    serveur.createTransportMovement.mockResolvedValueOnce(ok(tableau({ movements: [mouvement(), mouvement({ id: "TR-2" })] })));
    const body = newMovementBody({ ...movementDraftOf(mouvement()), label: "Convoi 2" }, false);
    expect(await store.getState().createTransport(body)).toEqual({ ok: true, id: "TR-2" });
    expect(store.getState().movements.map((m) => m.id)).toEqual(["TR-1", "TR-2"]);

    serveur.departTransportMovement.mockResolvedValueOnce(ok(tableau({ movements: [mouvement({ status: "en_route" })] })));
    expect(await store.getState().departTransport("TR-1")).toEqual({ ok: true });
    expect(serveur.departTransportMovement).toHaveBeenCalledWith("TR-1");
    expect(store.getState().transportBoard?.movements[0].status).toBe("en_route");

    serveur.reportTransportMovement.mockResolvedValueOnce(ko(409, "Le mouvement TR-1 n'est pas en route."));
    expect(await store.getState().reportTransport("TR-1", { etaMin: 30 })).toEqual({ ok: false, reason: "conflict", message: "Le mouvement TR-1 n'est pas en route." });
    // Un conflit fait relire les mouvements.
    expect(serveur.getTransportMovements).toHaveBeenCalledTimes(2);

    serveur.cancelTransportMovement.mockResolvedValueOnce(ko(403));
    expect(await store.getState().cancelTransport("TR-1", "Doublon")).toMatchObject({ ok: false, reason: "denied" });
    serveur.arriveTransportMovement.mockRejectedValueOnce(new Error("hors ligne"));
    expect(await store.getState().arriveTransport("TR-1")).toEqual({ ok: false, reason: "network" });
    serveur.updateTransportMovement.mockResolvedValueOnce(ko(400, ["label must be a string"]));
    expect(await store.getState().updateTransport("TR-1", { label: "" })).toEqual({ ok: false, reason: "invalid", message: "label must be a string" });
  });
});
