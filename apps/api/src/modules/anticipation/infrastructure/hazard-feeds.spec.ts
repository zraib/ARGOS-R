import { StationHazardFeeds } from "@/modules/anticipation/infrastructure/hazard-feeds";

type Args = ConstructorParameters<typeof StationHazardFeeds>;
const GAUGE = { gaugeId: "g", siteName: "Oued Loukkos — Ksar El Kébir", ll: [-5.9, 35], severity: "severe", peak: 320, thresholds: { unit: "m3/s", warning: 100, danger: 200, extreme: 300 } };
const STATUS = { provider: "open-meteo-glofas", degraded: false, fetchedAt: "2027-01-01T10:00:00.000Z" };
const event = (id: string, days: number, over: object = {}) => ({ id, time: new Date(Date.now() - days * 86_400_000).toISOString(), mag: 3.1, depth: -12, region: "MOROCCO", ll: [-5, 34], ...over });

function feeds({ gauges = [GAUGE], status = STATUS, forecast = jest.fn(async () => ({ unit: "m3/s", points: [{ start: "2027-01-02T00:00:00Z", value: 321.456 }] })), events = [] as object[], seismic = { ok: true, at: "2027-01-01T10:00:00.000Z" } } = {}) {
  const made = new StationHazardFeeds(
    { read: async () => ({ ok: true, at: null, data: null }) },
    { gauges: async () => gauges, forecast, status: () => status } as unknown as Args[1],
    { recent: async () => events, status: () => seismic } as unknown as Args[2],
  );
  return { made, forecast };
}

describe("Sources d'aléas de la station", () => {
  it("un oued porte ses seuils et sa série jour par jour", async () => {
    const r = await feeds().made.rivers();
    expect(r).toMatchObject({ ok: true, at: STATUS.fetchedAt });
    expect(r.data?.[0]).toMatchObject({ id: "g", unit: "m3/s", steps: { yellow: 100, orange: 200, red: 300 }, days: [{ date: "2027-01-02", value: 321.5 }], stated: { level: 3, value: 320 } });
  });

  it("un fournisseur à la jauge ne reçoit pas une requête par oued", async () => {
    const { made, forecast } = feeds({ status: { ...STATUS, provider: "google-flood-hub" } });
    const r = await made.rivers();
    expect(forecast).not.toHaveBeenCalled();
    expect(r.data?.[0]).toMatchObject({ days: [], stated: { level: 3 } });
  });

  it("une série qui échoue laisse l'oued avec son statut", async () => {
    const r = await feeds({ forecast: jest.fn(async () => { throw new Error("429"); }) }).made.rivers();
    expect(r.data?.[0]).toMatchObject({ days: [], stated: { level: 3 } });
  });

  it("aucun oued lu : aucune donnée, et la source est dite muette", async () => {
    expect(await feeds({ gauges: [] }).made.rivers()).toMatchObject({ ok: false, data: null });
  });

  it("garde trente jours de séismes, profondeur positive", async () => {
    const r = await feeds({ events: [event("a", 1), event("b", 29), event("c", 31)] }).made.quakes();
    expect(r.data?.map((q) => [q.id, q.depth])).toEqual([["a", 12], ["b", 12]]);
  });

  it("une liste vide d'une source muette n'est pas « aucun séisme »", async () => {
    expect((await feeds({ seismic: { ok: false, at: null as unknown as string } }).made.quakes()).data).toBeNull();
    expect((await feeds().made.quakes()).data).toEqual([]);
  });
});
