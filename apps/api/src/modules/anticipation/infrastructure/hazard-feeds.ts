// ============================================================================
// IRIS — les trois sources d'aléas, telles que l'anticipation les lit : météo
// des provinces, oueds (courtier des crues), séismes (CSEM)
// ============================================================================

import type { FloodGauge, FloodSeverity, FloodService } from "@/modules/domain/flood.service";
import type { SeismicService } from "@/modules/domain/seismic.service";
import type { WatchLevel } from "@/modules/anticipation/domain/hazards";
import type { ProvinceWeather, RiverOutlook } from "@/modules/anticipation/domain/outlook";
import { QUAKE_WINDOW_DAYS, type Quake } from "@/modules/anticipation/domain/quakes";
import type { FeedRead, HazardFeeds } from "@/modules/anticipation/ports/anticipation.ports";
import type { ProvinceWeatherFeed } from "@/modules/anticipation/infrastructure/province-weather";

const SEVERITY: Record<FloodSeverity, WatchLevel | null> = { no_flooding: 1, above_normal: 2, severe: 3, extreme: 4, unknown: null };
/** En dessous, le séisme n'est ressenti par personne et le relevé devient illisible. */
const MIN_MAG = 2;

export class StationHazardFeeds implements HazardFeeds {
  constructor(
    private readonly provinceWeather: Pick<ProvinceWeatherFeed, "read">,
    private readonly floods: Pick<FloodService, "gauges" | "forecast" | "status">,
    private readonly seismic: Pick<SeismicService, "recent" | "status">,
  ) {}

  weather(): Promise<FeedRead<ProvinceWeather[]>> {
    return this.provinceWeather.read();
  }

  async rivers(): Promise<FeedRead<RiverOutlook[]>> {
    const gauges = await this.floods.gauges();
    const status = this.floods.status();
    // Google Flood Hub demande une requête par jauge : on s'en tient alors au statut qu'il donne.
    const daily = status.provider === "open-meteo-glofas";
    const data = await Promise.all(gauges.map((g) => this.river(g, daily)));
    return { ok: !status.degraded && data.length > 0, at: status.fetchedAt, data: data.length > 0 ? data : null };
  }

  async quakes(): Promise<FeedRead<Quake[]>> {
    const events = await this.seismic.recent(MIN_MAG, "morocco");
    const status = this.seismic.status();
    const from = Date.now() - QUAKE_WINDOW_DAYS * 86_400_000;
    const data = events
      .filter((e) => Date.parse(e.time) >= from)
      .map((e) => ({ id: e.id, time: e.time, mag: e.mag, depth: Math.abs(e.depth), place: e.region, ll: e.ll }));
    // Une liste vide d'une source muette n'est pas « aucun séisme ».
    return { ok: status.ok, at: status.at, data: events.length === 0 && !status.ok ? null : data };
  }

  private async river(g: FloodGauge, daily: boolean): Promise<RiverOutlook> {
    const level = SEVERITY[g.severity];
    const series = daily ? await this.floods.forecast(g.gaugeId).catch(() => null) : null;
    return {
      id: g.gaugeId,
      site: g.siteName,
      ll: g.ll,
      unit: g.thresholds?.unit ?? series?.unit ?? "unknown",
      steps: g.thresholds && { yellow: g.thresholds.warning, orange: g.thresholds.danger, red: g.thresholds.extreme ?? null },
      days: (series?.points ?? []).map((p) => ({ date: p.start.slice(0, 10), value: Math.round(p.value * 10) / 10 })),
      stated: level === null ? null : { level, value: g.peak },
    };
  }
}
