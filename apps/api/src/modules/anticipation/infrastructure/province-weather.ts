// ============================================================================
// IRIS — la météo des provinces (Open-Meteo), une lecture par heure
//
// Une seule requête demande les 75 chefs-lieux. Open-Meteo compte chaque lieu
// dans son quota : la réponse est gardée une heure, survit au redémarrage
// (instantané `weather-provinces`), et un échec ouvre cinq minutes de silence.
// Passé ce délai sans nouvelle, le dernier état connu est servi et la réponse
// dit que la source ne répond plus.
//
// Ce que la source ne donne pas reste `null` : un zéro dirait « pas de pluie ».
// ============================================================================

import { Logger } from "@nestjs/common";
import { loadDevState, saveDevState } from "@/common/dev-store";
import type { DayWeather } from "@/modules/anticipation/domain/hazards";
import { WATCH_DAYS, type ProvinceWeather } from "@/modules/anticipation/domain/outlook";
import type { ProvincePoint } from "@/modules/anticipation/domain/territory";
import type { FeedRead } from "@/modules/anticipation/ports/anticipation.ports";

const URL_BASE = "https://api.open-meteo.com/v1/forecast";
const TTL_MS = 3_600_000;
const COOL_MS = 300_000;
const TIMEOUT_MS = 20_000;
const NAME = "weather-provinces";
const DAILY = ["temperature_2m_max", "temperature_2m_min", "precipitation_sum", "precipitation_probability_max", "wind_speed_10m_max", "wind_gusts_10m_max", "snowfall_sum"] as const;

interface Kept {
  at: number;
  data: ProvinceWeather[];
}

type Series = (number | null)[] | undefined;

interface RawPlace {
  daily?: { time?: string[] } & Partial<Record<(typeof DAILY)[number], (number | null)[]>>;
  hourly?: { time?: string[]; relative_humidity_2m?: (number | null)[] };
}

const num = (s: Series, i: number): number | null => {
  const v = s?.[i];
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
};

/** L'humidité la plus basse de chaque jour, d'après la série horaire. */
function driest(hourly: RawPlace["hourly"]): Map<string, number> {
  const out = new Map<string, number>();
  hourly?.time?.forEach((t, i) => {
    const v = hourly.relative_humidity_2m?.[i];
    if (typeof v !== "number") return;
    const day = t.slice(0, 10);
    out.set(day, Math.min(out.get(day) ?? 100, Math.round(v)));
  });
  return out;
}

/** Une réponse Open-Meteo traduite en jours ; exportée pour les tests. */
export function daysOf(place: RawPlace | undefined): DayWeather[] {
  const d = place?.daily;
  const dry = driest(place?.hourly);
  return (d?.time ?? []).map((date, i) => ({
    date,
    tmax: num(d?.temperature_2m_max, i),
    tmin: num(d?.temperature_2m_min, i),
    rain: num(d?.precipitation_sum, i),
    rainProb: num(d?.precipitation_probability_max, i),
    wind: num(d?.wind_speed_10m_max, i),
    gust: num(d?.wind_gusts_10m_max, i),
    snow: num(d?.snowfall_sum, i),
    humidity: dry.get(date) ?? null,
  }));
}

export class ProvinceWeatherFeed {
  private readonly logger = new Logger("Météo des provinces");
  private kept: Kept | null;
  private failing = false;
  private coolUntil = 0;
  private running: Promise<void> | null = null;

  constructor(
    private readonly provinces: readonly ProvincePoint[],
    private readonly get: typeof fetch = (...a) => fetch(...a),
    private readonly now: () => number = Date.now,
  ) {
    const saved = loadDevState<Kept | null>(NAME, null);
    this.kept = saved && Array.isArray(saved.data) && saved.data.length > 0 && typeof saved.at === "number" ? saved : null;
  }

  async read(): Promise<FeedRead<ProvinceWeather[]>> {
    const fresh = this.kept !== null && this.now() - this.kept.at < TTL_MS;
    if (!fresh && this.now() >= this.coolUntil) await (this.running ??= this.refresh().finally(() => { this.running = null; }));
    return {
      ok: this.kept !== null && !this.failing,
      at: this.kept ? new Date(this.kept.at).toISOString() : null,
      data: this.kept?.data ?? null,
    };
  }

  private async refresh(): Promise<void> {
    try {
      const params = new URLSearchParams({
        latitude: this.provinces.map((p) => p.ll[1]).join(","),
        longitude: this.provinces.map((p) => p.ll[0]).join(","),
        daily: DAILY.join(","),
        hourly: "relative_humidity_2m",
        timezone: "Africa/Casablanca",
        forecast_days: String(WATCH_DAYS),
      });
      const res = await this.get(`${URL_BASE}?${params.toString()}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
      const raw = (await res.json()) as RawPlace | RawPlace[];
      const places = Array.isArray(raw) ? raw : [raw];
      // La réponse suit l'ordre demandé ; une réponse incomplète décalerait les provinces.
      if (places.length !== this.provinces.length) throw new Error(`Open-Meteo : ${places.length} lieux reçus sur ${this.provinces.length}`);
      const data = this.provinces.map((p, i) => ({ province: p.name, days: daysOf(places[i]) }));
      if (data.every((d) => d.days.length === 0)) throw new Error("Open-Meteo : réponse vide");
      this.kept = { at: this.now(), data };
      this.failing = false;
      saveDevState(NAME, this.kept);
    } catch (e) {
      this.failing = true;
      this.coolUntil = this.now() + COOL_MS;
      this.logger.warn(`Prévisions des provinces indisponibles : ${(e as Error).message}`);
    }
  }
}
