import {
  TransportStateError,
  TransportValidationError,
  arriveMovement,
  cancelMovement,
  compareMovements,
  createMovement,
  departMovement,
  emptyTransportState,
  observeMovement,
  readReport,
  readTransportInput,
  removeIncidentMovements,
  reportMovement,
  restoreTransportState,
  updateMovement,
  type TransportContext,
  type TransportFields,
} from "@/modules/transport/domain/movement";

const T0 = "2026-12-15T08:00:00.000Z";
const at = (min: number) => new Date(Date.parse(T0) + min * 60_000).toISOString();
const ctx = (min = 0, username = "cb.tahiri", name = "Lt-Col. S. Tahiri"): TransportContext => ({ at: at(min), actor: { username, name } });

const RABAT = { label: "Rabat", ll: [-6.84, 34.02] as [number, number] };
const MARRAKECH = { label: "Marrakech", ll: [-8.01, 31.63] as [number, number] };
const base: TransportFields = { incidentId: "INC-2616", label: "Convoi LOG-1", origin: RABAT, destination: MARRAKECH, durationMin: 300 };

describe("mouvements de transport — domaine", () => {
  it("lit et nettoie une saisie ; refuse ce qui n'a pas de sens", () => {
    expect(readTransportInput({ label: "  Convoi   LOG-1 ", kind: "supply", vehicleIds: ["VH-1", "VH-1", " VH-2 "], durationMin: 90 })).toEqual({
      label: "Convoi LOG-1",
      kind: "supply",
      vehicleIds: ["VH-1", "VH-2"],
      durationMin: 90,
    });
    expect(readTransportInput({ origin: { label: "Rabat", ll: [-6.8412345678, 34.02] } }).origin).toEqual({ label: "Rabat", ll: [-6.841235, 34.02] });
    expect(() => readTransportInput({ kind: "teleport" })).toThrow(TransportValidationError);
    expect(() => readTransportInput({ label: " " })).toThrow(TransportValidationError);
    expect(() => readTransportInput({ origin: { label: "Nulle part", ll: [200, 0] } })).toThrow(TransportValidationError);
    expect(() => readTransportInput({ durationMin: 0 })).toThrow(TransportValidationError);
    expect(() => readTransportInput({ durationMin: 1.5 })).toThrow(TransportValidationError);
    expect(() => readReport({})).toThrow(TransportValidationError);
    expect(() => readReport({ note: "  " })).toThrow(TransportValidationError);
    expect(readReport({ etaMin: 0 })).toEqual({ etaMin: 0 });
  });

  it("inscrit prévu, ou parti à l'instant ; le départ fixe l'arrivée prévue", () => {
    const { state, movement } = createMovement(emptyTransportState(), base, ctx());
    expect(movement).toMatchObject({ id: "TR-1", kind: "logistics", status: "planned", departAt: null, etaAt: null, means: "", vehicleIds: [] });
    expect(movement.history).toEqual([{ kind: "created", at: T0, by: "cb.tahiri", byName: "Lt-Col. S. Tahiri" }]);

    const parti = departMovement(state, "TR-1", ctx(10)).movement;
    expect(parti).toMatchObject({ status: "en_route", departAt: at(10), plannedEtaAt: at(310), etaAt: at(310) });
    expect(parti.history.map((e) => e.kind)).toEqual(["created", "departed"]);
    expect(() => departMovement(departMovement(state, "TR-1", ctx(10)).state, "TR-1", ctx(11))).toThrow(TransportStateError);

    const direct = createMovement(state, base, { ...ctx(5), departNow: true }).movement;
    expect(direct).toMatchObject({ id: "TR-2", status: "en_route", departAt: at(5), plannedEtaAt: at(305) });
    expect(() => createMovement(emptyTransportState(), { ...base, origin: undefined }, ctx())).toThrow(TransportValidationError);
  });

  it("un point de situation déplace l'arrivée attendue, pas l'arrivée prévue ; l'arrivée et l'annulation ferment la fiche", () => {
    let state = createMovement(emptyTransportState(), base, { ...ctx(), departNow: true }).state;
    expect(() => reportMovement(createMovement(emptyTransportState(), base, ctx()).state, "TR-1", { note: "x" }, ctx())).toThrow(TransportStateError);

    state = reportMovement(state, "TR-1", { ll: [-7.4, 32.8], etaMin: 200, note: "Bouchon à Settat" }, ctx(120, "rep", "Cdt. Y. Berrada")).state;
    let m = state.movements[0];
    expect(m).toMatchObject({ plannedEtaAt: at(300), etaAt: at(320), lastReport: { ll: [-7.4, 32.8], at: at(120), byName: "Cdt. Y. Berrada" } });
    expect(m.history[2]).toMatchObject({ kind: "report", note: "Bouchon à Settat", etaMin: 200, ll: [-7.4, 32.8] });

    // Un point sans position garde la dernière position déclarée.
    state = reportMovement(state, "TR-1", { note: "Repart" }, ctx(130)).state;
    expect(state.movements[0].lastReport).toMatchObject({ ll: [-7.4, 32.8], at: at(130) });

    state = arriveMovement(state, "TR-1", ctx(330)).state;
    m = state.movements[0];
    expect(m).toMatchObject({ status: "arrived", arrivedAt: at(330) });
    expect(() => updateMovement(state, "TR-1", { label: "Autre" }, ctx(331))).toThrow(TransportStateError);
    expect(() => cancelMovement(state, "TR-1", "trop tard", ctx(331))).toThrow(TransportStateError);

    const prevu = createMovement(emptyTransportState(), base, ctx()).state;
    expect(() => cancelMovement(prevu, "TR-1", " ", ctx(1))).toThrow(TransportValidationError);
    const annule = cancelMovement(prevu, "TR-1", "Route coupée", ctx(2)).movement;
    expect(annule).toMatchObject({ status: "cancelled", cancelledAt: at(2), cancelNote: "Route coupée" });
    expect(() => arriveMovement(cancelMovement(prevu, "TR-1", "x", ctx(2)).state, "TR-1", ctx(3))).toThrow(TransportStateError);
  });

  it("modifie les champs ; la durée ne change plus une fois parti, l'incident jamais", () => {
    const prevu = createMovement(emptyTransportState(), base, ctx()).state;
    const same = updateMovement(prevu, "TR-1", { label: "Convoi LOG-1" }, ctx(1));
    expect(same.state).toBe(prevu);
    const changed = updateMovement(prevu, "TR-1", { label: "Convoi LOG-1 bis", durationMin: 320, cargo: "Tentes" }, ctx(1)).movement;
    expect(changed.history[1]).toMatchObject({ kind: "changed", fields: ["label", "cargo", "durationMin"] });
    expect(() => updateMovement(prevu, "TR-1", { incidentId: "INC-1" }, ctx(1))).toThrow(TransportValidationError);
    const parti = departMovement(prevu, "TR-1", ctx(1)).state;
    expect(() => updateMovement(parti, "TR-1", { durationMin: 100 }, ctx(2))).toThrow(TransportStateError);
    expect(updateMovement(parti, "TR-1", { cargo: "Vivres" }, ctx(2)).movement.cargo).toBe("Vivres");
  });

  it("lit l'avancement, le temps restant et le retard à l'heure du serveur", () => {
    const now = (min: number) => new Date(Date.parse(at(min)));
    const prevu = createMovement(emptyTransportState(), base, ctx()).movement;
    expect(observeMovement(prevu, now(0))).toEqual({ progress: 0, progressBasis: "none", etaMin: 300, delayMin: 0, overdue: false, position: null });

    // Sans position : l'heure dit où il devrait être.
    let state = createMovement(emptyTransportState(), base, { ...ctx(), departNow: true }).state;
    let r = observeMovement(state.movements[0], now(150));
    expect(r).toMatchObject({ progress: 50, progressBasis: "time", etaMin: 150, delayMin: 0, overdue: false });
    expect(r.position).toMatchObject({ source: "estimate", ll: [-7.425, 32.825] });

    // Une position déclarée : la distance restante.
    state = reportMovement(state, "TR-1", { ll: MARRAKECH.ll.map((v, i) => v + (RABAT.ll[i] - v) * 0.25) as [number, number], etaMin: 100 }, ctx(240)).state;
    r = observeMovement(state.movements[0], now(240));
    expect(r.progressBasis).toBe("position");
    expect(r.progress).toBeGreaterThanOrEqual(74);
    expect(r.progress).toBeLessThanOrEqual(76);
    expect(r).toMatchObject({ etaMin: 100, delayMin: 40, overdue: false, position: { source: "report" } });

    // Un traceur plus récent l'emporte sur le point déclaré.
    r = observeMovement(state.movements[0], now(250), { ll: [-7.99, 31.66], at: at(249) });
    expect(r.position).toMatchObject({ source: "tracker", ll: [-7.99, 31.66] });
    expect(r.progress).toBe(99);

    // L'arrivée attendue passée sans arrivée déclarée : le retard grandit.
    r = observeMovement(state.movements[0], now(400));
    expect(r).toMatchObject({ etaMin: 0, delayMin: 100, overdue: true });

    const arrive = arriveMovement(state, "TR-1", ctx(345)).movement;
    expect(observeMovement(arrive, now(500))).toMatchObject({ progress: 100, etaMin: 0, delayMin: 45, position: null });
  });

  it("trie, retire les mouvements d'un incident, relit un état enregistré", () => {
    let state = createMovement(emptyTransportState(), base, ctx()).state; // TR-1 prévu
    state = createMovement(state, { ...base, incidentId: "INC-9" }, { ...ctx(1), departNow: true }).state; // TR-2 en route
    state = createMovement(state, { ...base, durationMin: 10 }, { ...ctx(2), departNow: true }).state; // TR-3 en route, arrive plus tôt
    state = cancelMovement(state, "TR-1", "Doublon", ctx(3)).state;
    expect([...state.movements].sort(compareMovements).map((m) => m.id)).toEqual(["TR-3", "TR-2", "TR-1"]);

    const { state: rest, removed } = removeIncidentMovements(state, "INC-9");
    expect(removed).toBe(1);
    expect(rest.movements.map((m) => m.id)).toEqual(["TR-1", "TR-3"]);

    const restored = restoreTransportState(JSON.parse(JSON.stringify({ ...rest, movements: [...rest.movements, { id: "X" }, rest.movements[0]] })));
    expect(restored.movements.map((m) => m.id)).toEqual(["TR-1", "TR-3"]);
    expect(restored.seq).toBe(3);
    expect(restoreTransportState(null)).toEqual(emptyTransportState());
  });
});
