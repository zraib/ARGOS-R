// ============================================================================
// IRIS — mouvements de transport : cas d'usage (portée, véhicules, traceurs, gestes)
// ============================================================================
import { TransportService, type TransportReader } from "@/modules/transport/application/transport.service";
import { TransportNotFoundError, TransportStateError, TransportValidationError, emptyTransportState, type TrackerFix, type TransportState } from "@/modules/transport/domain/movement";
import { demoTransportState, withoutDemo } from "@/modules/transport/infrastructure/demo-transport";
import type { FleetVehicle, TransportStore } from "@/modules/transport/ports/transport.ports";

const NOW = new Date("2026-12-15T08:00:00.000Z");
const FLEET: FleetVehicle[] = [
  { id: "VH-1", plate: "21-0147", kind: "truck", model: "Renault Kerax", status: "available", holderKind: "unit", unitId: "U1", unitName: "1er RIM" },
  { id: "VH-3", plate: "21-0233", kind: "ambulance", model: "Toyota", status: "available", holderKind: "unit", unitId: "U2", unitName: "Protection civile Agadir" },
];
const TITLES: Record<string, string> = { "INC-2616": "Séisme Al Haouz", "INC-2617": "Crue Ourika" };
const RABAT = { label: "Rabat", ll: [-6.84, 34.02] as [number, number] };
const MARRAKECH = { label: "Marrakech", ll: [-8.01, 31.63] as [number, number] };
const base = { incidentId: "INC-2616", label: "Convoi LOG-1", origin: RABAT, destination: MARRAKECH, durationMin: 300 };

function setup(initial: TransportState = emptyTransportState(), fix: TrackerFix | null = null) {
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
    { changed: () => (events += 1) },
    { now: () => now },
  );
  return { service, saved, events: () => events, asked, later: (min: number) => (now = new Date(NOW.getTime() + min * 60_000)) };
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
});
