// ============================================================================
// IRIS — mouvements de transport : cas d'usage (portée, véhicules, traceurs, gestes)
// ============================================================================
import { TransportService, type TransportReader } from "@/modules/transport/application/transport.service";
import { TransportNotFoundError, TransportStateError, TransportValidationError, emptyTransportState, type TrackerFix, type TransportState } from "@/modules/transport/domain/movement";
import { demoTransportState, withoutDemo } from "@/modules/transport/infrastructure/demo-transport";
import type { FleetVehicle, RoadBar, RoadWarning, TracedRoad, TransportStore } from "@/modules/transport/ports/transport.ports";

const NOW = new Date("2026-12-15T08:00:00.000Z");
const FLEET: FleetVehicle[] = [
  { id: "VH-1", plate: "21-0147", kind: "truck", model: "Renault Kerax", status: "available", holderKind: "unit", unitId: "U1", unitName: "1er RIM" },
  { id: "VH-3", plate: "21-0233", kind: "ambulance", model: "Toyota", status: "available", holderKind: "unit", unitId: "U2", unitName: "Protection civile Agadir" },
];
const TITLES: Record<string, string> = { "INC-2616": "Séisme Al Haouz", "INC-2617": "Crue Ourika" };
const RABAT = { label: "Rabat", ll: [-6.84, 34.02] as [number, number] };
const MARRAKECH = { label: "Marrakech", ll: [-8.01, 31.63] as [number, number] };
const base = { incidentId: "INC-2616", label: "Convoi LOG-1", origin: RABAT, destination: MARRAKECH, durationMin: 300 };

/** Une route entre Rabat et Marrakech, et ce qui la barre à mi-chemin. */
const MI_CHEMIN: [number, number] = [-7.4, 32.8];
const ROUTES: Record<string, TracedRoad> = { "TRC-1": { id: "TRC-1", name: "Axe sud", state: "active" }, "TRC-2": { id: "TRC-2", name: "Ancienne piste", state: "lifted" } };
const BARRAGE: RoadBar = { id: "TRC-8", name: "Pont de Settat", kind: "roadblock", state: "active" };

function setup(initial: TransportState = emptyTransportState(), fix: TrackerFix | null = null) {
  const warned: RoadWarning[] = [];
  /** Passé mi-chemin, il n'a plus rien devant lui. */
  const between = (_id: string, from: [number, number], to: [number, number]): [number, number][] => (from[1] <= MI_CHEMIN[1] ? [to] : [MI_CHEMIN, to]);
  const saved: TransportState[] = [];
  let events = 0;
  let now = NOW;
  const asked: string[][] = [];
  const store: TransportStore = { load: () => initial, save: (s) => saved.push(s) };
  const service = new TransportService(
    store,
    { nameOf: (u) => (u === "cb.tahiri" ? "Lt-Col. S. Tahiri" : u) },
    { titleOf: (id) => TITLES[id] },
    { find: (id) => FLEET.find((v) => v.id === id), list: () => FLEET },
    {
      lastFix: async (ids) => {
        asked.push([...ids]);
        return fix;
      },
    },
    {
      find: (incidentId, id) => (incidentId === "INC-2616" ? ROUTES[id] : undefined),
      between,
      barring: (_incidentId, road) => (road.length > 1 ? [BARRAGE] : []),
    },
    { changed: () => (events += 1), roadClosed: (w) => warned.push(w) },
    { now: () => now },
  );
  return { service, saved, events: () => events, asked, warned, later: (min: number) => (now = new Date(NOW.getTime() + min * 60_000)) };
}

const reader = (over: Partial<TransportReader> = {}): TransportReader => ({
  username: "cb.tahiri",
  canCreate: true,
  canEdit: true,
  seesFleet: true,
  sees: () => true,
  side: "military",
  seesHolder: () => true,
  ...over,
});

describe("TransportService", () => {
  it("inscrit au nom du compte, à l'heure du serveur ; enregistre, prévient et nomme l'incident et les véhicules", async () => {
    const { service, saved, events } = setup();
    const view = await service.create({ ...base, vehicleIds: ["VH-1"] }, reader());
    expect(view.movements[0]).toMatchObject({
      id: "TR-1",
      status: "planned",
      incidentTitle: "Séisme Al Haouz",
      vehicles: [{ id: "VH-1", plate: "21-0147", kind: "truck", unitName: "1er RIM", found: true }],
      createdAt: NOW.toISOString(),
      progress: 0,
      position: null,
    });
    expect(view.movements[0].history[0]).toMatchObject({ kind: "created", byName: "Lt-Col. S. Tahiri" });
    expect(view.movements[0]).not.toHaveProperty("seeded");
    expect(saved).toHaveLength(1);
    expect(events()).toBe(1);
    expect(view).toMatchObject({ canCreate: true, canEdit: true });
    expect(view.fleet.map((v) => v.id)).toEqual(["VH-1", "VH-3"]);
  });

  it("refuse un incident inconnu ou hors de portée, et un véhicule absent du parc", async () => {
    const { service, saved } = setup();
    await expect(service.create({ ...base, incidentId: "INC-9999" }, reader())).rejects.toThrow(TransportNotFoundError);
    await expect(service.create({ ...base, incidentId: "INC-2617" }, reader({ sees: (id) => id === "INC-2616" }))).rejects.toThrow(TransportNotFoundError);
    await expect(service.create({ ...base, vehicleIds: ["VH-99"] }, reader())).rejects.toThrow(TransportNotFoundError);
    await expect(service.create({ ...base, label: " " }, reader())).rejects.toThrow(TransportValidationError);
    expect(saved).toHaveLength(0);
  });

  it("le compte ne lit et ne touche que les mouvements des incidents qu'il voit", async () => {
    const { service } = setup();
    await service.create(base, reader());
    await service.create({ ...base, incidentId: "INC-2617", label: "Crue" }, reader());
    const deployed = reader({ sees: (id) => id === "INC-2616" });
    expect((await service.view(deployed)).movements.map((m) => m.id)).toEqual(["TR-1"]);
    await expect(service.depart("TR-2", deployed)).rejects.toThrow(TransportNotFoundError);
    await expect(service.update("TR-2", { label: "x" }, deployed)).rejects.toThrow(TransportNotFoundError);
    await expect(service.cancel("TR-404", "doublon", deployed)).rejects.toThrow(TransportNotFoundError);
  });

  it("le parc n'est servi qu'à qui écrit et lit l'équipement", async () => {
    const { service } = setup();
    expect((await service.view(reader({ seesFleet: false }))).fleet).toEqual([]);
    expect((await service.view(reader({ canCreate: false, canEdit: false }))).fleet).toEqual([]);
    expect((await service.view(reader({ canCreate: false }))).fleet).toHaveLength(2);
  });

  it("cycle complet : départ, point de situation, arrivée ; l'annulation d'un arrivé est refusée", async () => {
    const t = setup();
    await t.service.create({ ...base, depart: true }, reader());
    t.later(100);
    let m = (await t.service.report("TR-1", { ll: [-7.4, 32.8], etaMin: 240 }, reader())).movements[0];
    expect(m).toMatchObject({ status: "en_route", lastReport: { ll: [-7.4, 32.8], byName: "Lt-Col. S. Tahiri" }, etaMin: 240, delayMin: 40 });
    expect(m.position).toMatchObject({ source: "report", ll: [-7.4, 32.8] });
    await expect(t.service.update("TR-1", { durationMin: 200 }, reader())).rejects.toThrow(TransportStateError);
    t.later(330);
    m = (await t.service.arrive("TR-1", reader())).movements[0];
    expect(m).toMatchObject({ status: "arrived", progress: 100, etaMin: 0, position: null });
    await expect(t.service.cancel("TR-1", "erreur", reader())).rejects.toThrow(TransportStateError);
    expect(m.history.map((e) => e.kind)).toEqual(["created", "departed", "report", "arrived"]);
  });

  it("une modification qui ne change rien n'enregistre rien", async () => {
    const { service, saved } = setup();
    await service.create(base, reader());
    await service.update("TR-1", { label: "Convoi LOG-1" }, reader());
    expect(saved).toHaveLength(1);
    await service.update("TR-1", { label: "Convoi LOG-2", vehicleIds: ["VH-3"] }, reader());
    expect(saved).toHaveLength(2);
  });

  it("la position du traceur l'emporte quand elle est plus récente que le dernier point", async () => {
    const fix: TrackerFix = { ll: [-7.9, 31.9], at: "2026-12-15T07:59:00.000Z" };
    const t = setup(demoTransportState(NOW), fix);
    const view = await t.service.view(reader());
    const log1 = view.movements.find((m) => m.id === "TR-1")!;
    expect(log1.position).toMatchObject({ source: "tracker", ll: [-7.9, 31.9] });
    // L'hélicoptère n'a pas de véhicule nommé : pas de traceur interrogé, position estimée.
    const evasan = view.movements.find((m) => m.id === "TR-3")!;
    expect(evasan.position?.source).toBe("estimate");
    // Seuls les mouvements en route avec des véhicules interrogent les traceurs.
    expect(t.asked).toEqual(expect.arrayContaining([["VH-9"], ["VH-1", "VH-3"], ["VH-10"]]));
    expect(t.asked).toHaveLength(3);
    // Un véhicule retiré du parc reste nommé par son identifiant.
    expect(log1.vehicles).toEqual([{ id: "VH-9", plate: "VH-9", kind: "other", unitName: "", found: false }]);
  });

  it("la démonstration : en route d'abord, par arrivée attendue ; un incident supprimé emporte ses mouvements", async () => {
    const t = setup(demoTransportState(NOW));
    const view = await t.service.view(reader());
    expect(view.movements.map((m) => `${m.id}:${m.status}`)).toEqual(["TR-3:en_route", "TR-2:en_route", "TR-1:en_route", "TR-4:en_route", "TR-5:planned"]);
    expect(t.service.documents("INC-2616")).toBe(false);
    await t.service.depart("TR-5", reader());
    expect(t.service.documents("INC-2616")).toBe(true);
    expect(withoutDemo(demoTransportState(NOW)).removed).toBe(5);
    expect(t.service.dropIncident("INC-2616")).toBe(5);
    expect(t.service.dropIncident("INC-2616")).toBe(0);
    expect((await t.service.view(reader())).movements).toEqual([]);
  });

  it("ADR 0073 : il suit un itinéraire de son opération, ouvert ou prévu ; sans itinéraire, IRIS n'annonce rien", async () => {
    const { service } = setup();
    const r = reader();
    const muet = (await service.create(base, r)).movements[0];
    expect(muet).toMatchObject({ road: [], bars: [] });
    expect(muet).not.toHaveProperty("route");
    await expect(service.create({ ...base, routeId: "TRC-7" }, r)).rejects.toThrow(TransportValidationError);
    await expect(service.create({ ...base, incidentId: "INC-2617", routeId: "TRC-1" }, r)).rejects.toThrow(TransportValidationError);
    await expect(service.update("TR-1", { routeId: "TRC-2" }, r)).rejects.toThrow("est fermé");

    const suivi = (await service.update("TR-1", { routeId: "TRC-1" }, r)).movements[0];
    expect(suivi).toMatchObject({ route: { name: "Axe sud", state: "active" }, road: [RABAT.ll, MI_CHEMIN, MARRAKECH.ll, MARRAKECH.ll], bars: [{ id: "TRC-8" }] });
    expect(suivi.history.at(-1)).toMatchObject({ kind: "changed", fields: ["routeId"] });
    // Le même itinéraire ne compte pas pour un changement ; vide, il s'efface.
    expect((await service.update("TR-1", { routeId: "TRC-1", cargo: "Eau" }, r)).movements[0].history.at(-1)).toMatchObject({ fields: ["cargo"] });
    expect((await service.update("TR-1", { routeId: "" }, r)).movements[0]).not.toHaveProperty("routeId");
  });

  it("ADR 0073 : ce qu'il a dépassé ne le regarde plus, mais une position estimée ne le prouve pas ; estimée, elle suit la route", async () => {
    const t = setup();
    const r = reader();
    await t.service.create({ ...base, routeId: "TRC-1", depart: true }, r);
    t.later(290);
    const estime = (await t.service.view(r)).movements[0];
    expect(estime.position?.source).toBe("estimate");
    expect(estime.bars).toHaveLength(1);
    t.later(0);
    // Au tiers du temps, il est avant le détour, pas sur la ligne droite.
    t.later(100);
    const [lng, lat] = (await t.service.view(r)).movements[0].position!.ll;
    expect(Math.abs((lng - RABAT.ll[0]) / (MI_CHEMIN[0] - RABAT.ll[0]) - (lat - RABAT.ll[1]) / (MI_CHEMIN[1] - RABAT.ll[1]))).toBeLessThan(0.001);
    expect((await t.service.report("TR-1", { ll: [-7.6, 32.4] }, r)).movements[0].bars).toEqual([]);
  });

  it("ADR 0073 : la route qui se ferme devant lui est dite une fois, à ceux qui le conduisent", async () => {
    const t = setup();
    const r = reader();
    await t.service.create({ ...base, routeId: "TRC-1", vehicleIds: ["VH-1"] }, r);
    await t.service.create({ ...base, label: "Sans itinéraire" }, r);
    const by = { username: "h.amrani", name: "Cdt H. Amrani" };
    const change = { incidentId: "INC-2616", by, bar: BARRAGE, cuts: (road: readonly [number, number][]) => road.length > 1 };
    await t.service.roadChanged(change);
    expect(t.warned).toEqual([expect.objectContaining({ movement: expect.objectContaining({ id: "TR-1" }), holders: [{ kind: "unit", id: "U1" }], road: ROUTES["TRC-1"], bar: BARRAGE, by })]);
    await t.service.roadChanged({ ...change, cuts: () => false });
    await t.service.roadChanged({ ...change, incidentId: "INC-2617" });
    expect(t.warned).toHaveLength(1);
    await t.service.roadChanged({ incidentId: "INC-2616", by, closed: { ...ROUTES["TRC-1"], state: "lifted" } });
    expect(t.warned.at(-1)).not.toHaveProperty("bar");
    // Arrivé, il n'est plus sur la route.
    await t.service.depart("TR-1", r);
    await t.service.arrive("TR-1", r);
    await t.service.roadChanged(change);
    expect(t.warned).toHaveLength(2);
  });
});
