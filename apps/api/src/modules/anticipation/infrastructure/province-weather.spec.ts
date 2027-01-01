import { ProvinceWeatherFeed, daysOf } from "@/modules/anticipation/infrastructure/province-weather";

jest.mock("@/common/dev-store", () => ({ loadDevState: (_: string, d: unknown) => d, saveDevState: jest.fn() }));

const PLACES = [
  { name: "Ifrane", region: "Fès-Meknès", ll: [-5.11, 33.53] as [number, number] },
  { name: "Larache", region: "Tanger-Tétouan-Al Hoceïma", ll: [-6.15, 35.19] as [number, number] },
];
const place = (rain: number | null) => ({
  daily: { time: ["2027-01-01"], temperature_2m_max: [12.34], temperature_2m_min: [-3], precipitation_sum: [rain], precipitation_probability_max: [80], wind_speed_10m_max: [20], wind_gusts_10m_max: [41], snowfall_sum: [2] },
  hourly: { time: ["2027-01-01T00:00", "2027-01-01T13:00"], relative_humidity_2m: [70, 31] },
});
const answer = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function feed(get: jest.Mock) {
  const clock = { now: 1_000_000 };
  return { clock, source: new ProvinceWeatherFeed(PLACES, get as unknown as typeof fetch, () => clock.now) };
}

describe("Météo des provinces", () => {
  it("garde une valeur absente absente : pas de zéro à la place", () => {
    expect(daysOf(place(null))[0]).toMatchObject({ rain: null, tmax: 12.3, tmin: -3, humidity: 31 });
    expect(daysOf(undefined)).toEqual([]);
  });

  it("demande tous les chefs-lieux en une requête, et rend chaque réponse à sa province", async () => {
    const get = jest.fn(() => answer([place(5), place(74)]));
    const { source } = feed(get);
    const r = await source.read();
    expect(r.ok).toBe(true);
    expect(r.data?.map((p) => [p.province, p.days[0].rain])).toEqual([["Ifrane", 5], ["Larache", 74]]);
    const url = new URL((get.mock.calls as unknown as [string][])[0][0]);
    expect(url.searchParams.get("latitude")).toBe("33.53,35.19");
  });

  it("garde la réponse une heure, puis la relit", async () => {
    const get = jest.fn(() => answer([place(5), place(74)]));
    const { source, clock } = feed(get);
    await source.read();
    clock.now += 59 * 60_000;
    await source.read();
    expect(get).toHaveBeenCalledTimes(1);
    clock.now += 2 * 60_000;
    await source.read();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("deux lectures en même temps ne font qu'une requête", async () => {
    const get = jest.fn(() => answer([place(5), place(74)]));
    const { source } = feed(get);
    await Promise.all([source.read(), source.read()]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("source en panne : dernier état connu, panne dite, et cinq minutes de silence", async () => {
    const get = jest.fn(() => answer([place(5), place(74)]));
    const { source, clock } = feed(get);
    await source.read();
    get.mockImplementation(() => answer({ error: true }, 429));
    clock.now += 2 * 3_600_000;
    const r = await source.read();
    expect(r.ok).toBe(false);
    expect(r.data).toHaveLength(2);
    expect(r.at).toBe(new Date(1_000_000).toISOString());
    await source.read();
    expect(get).toHaveBeenCalledTimes(2);
    clock.now += 6 * 60_000;
    get.mockImplementation(() => answer([place(1), place(2)]));
    expect((await source.read()).ok).toBe(true);
  });

  it("jamais lue et muette : aucune donnée, pas un pays au vert", async () => {
    const { source } = feed(jest.fn(() => Promise.reject(new Error("réseau coupé"))));
    expect(await source.read()).toEqual({ ok: false, at: null, data: null });
  });

  it("refuse une réponse incomplète, qui décalerait les provinces", async () => {
    const { source } = feed(jest.fn(() => answer([place(5)])));
    expect((await source.read()).data).toBeNull();
  });
});
