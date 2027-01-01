// ============================================================================
// IRIS — l'anticipation : lire les sources, dresser le tableau de vigilance,
// le confronter aux moyens, prévenir quand il monte
//
// Le tableau est recalculé à chaque lecture sur l'état présent des sources
// (qui gardent leur propre cache). La vigie passe toutes les vingt minutes,
// que quelqu'un regarde ou non.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import { THRESHOLDS, type DayWeather, type HazardKind, type Steps, type WatchLevel } from "@/modules/anticipation/domain/hazards";
import { riverLevel, watchBoard, type DayLevels, type ProvinceOutlook, type RegionOutlook, type RiverSteps, type WatchBoard } from "@/modules/anticipation/domain/outlook";
import { PROJECTION_RULES, project, type Projection } from "@/modules/anticipation/domain/projection";
import { QUAKE_WINDOW_DAYS, aftershocks, intensities, intensityAt, reachOf, type AftershockOdds, type ProvinceIntensity, type Quake } from "@/modules/anticipation/domain/quakes";
import { gapsOf, plansFor, rankGaps, type Gap, type PlanRef, type RegionMeans } from "@/modules/anticipation/domain/readiness";
import { kmBetween, nearestProvince } from "@/modules/anticipation/domain/territory";
import { watchRound, type VigilState, type WatchChange } from "@/modules/anticipation/domain/vigil";
import {
  CAPACITY_READINGS,
  HAZARD_FEEDS,
  PROJECTED,
  REGISTERS,
  TERRITORY,
  VIGIL_ALERTS,
  VIGIL_CLOCK,
  VIGIL_STORE,
  type CapacityReadings,
  type FeedRead,
  type HazardFeeds,
  type ProjectedKey,
  type Registers,
  type SiteFact,
  type SiteKind,
  type Territory,
  type VigilAlerts,
  type VigilClock,
  type VigilStore,
} from "@/modules/anticipation/ports/anticipation.ports";

/** La vigie repasse à cet intervalle, en minutes. */
export const ROUND_MINUTES = 20;

/** Ce que le compte peut lire : les registres fermés sont absents de la réponse. */
export interface WatchReader {
  hospitals: boolean;
  shelters: boolean;
  units: boolean;
  plans: boolean;
  /** Ce moyen lui est-il visible ? */
  sees(kind: SiteKind, id: string): boolean;
  /** Cette opération lui est-elle visible ? */
  reaches(operationId: string): boolean;
  /** Compte civil : il ne lit que la part des moyens civils. */
  civil: boolean;
  /** Cette série de capacité lui est-elle ouverte ? */
  series(key: ProjectedKey): boolean;
}

export type FeedName = "weather" | "rivers" | "quakes";

/** L'état d'une source d'aléas. */
export interface FeedState {
  source: FeedName;
  /** Faux : la source ne répond plus ; ce qui est servi est le dernier état connu, ou rien. */
  ok: boolean;
  /** Heure de la donnée servie (ISO 8601) ; `null` : jamais lue. */
  at: string | null;
}

/** Les seuils de la station, par mesure. Ceux d'un oued sont portés par son point. */
export interface WatchThresholds {
  rain: Steps;
  gust: Steps;
  tmax: Steps;
  tmin: Steps;
  snow: Steps;
  intensity: Steps;
  fire: Steps;
}

/** Une région : sa vigilance, ses moyens, les plans qui couvrent ses aléas. */
export interface RegionWatch extends RegionOutlook {
  means: RegionMeans;
  /** Par aléa au-dessus du vert ; absent quand le compte ne lit pas les plans. */
  cover?: { hazard: HazardKind; plans: PlanRef[] }[];
}

/** Le tableau de vigilance (`GET /anticipation/watch`). */
export interface WatchView {
  at: string;
  /** Les jours couverts (AAAA-MM-JJ), aujourd'hui en tête. */
  days: string[];
  feeds: FeedState[];
  thresholds: WatchThresholds;
  /** De la plus exposée à la moins exposée. */
  regions: RegionWatch[];
  provinces: ProvinceOutlook[];
  /** Ce qui manque aux régions menacées, du plus urgent au moins urgent. */
  gaps: Gap[];
  /** Les derniers changements de niveau, du plus récent au plus ancien. */
  changes: WatchChange[];
}

/** La prévision d'une province, jour par jour. */
export interface ProvinceForecast {
  province: string;
  ll: [number, number];
  days: DayWeather[];
  levels: DayLevels;
}

/** Un oued de la région et ses seuils. */
export interface RiverForecast {
  id: string;
  site: string;
  province: string;
  unit: "m3/s" | "m" | "unknown";
  steps: RiverSteps | null;
  days: { date: string; value: number; level: WatchLevel | null }[];
}

/** La prévision détaillée d'une région (`GET /anticipation/forecast`). */
export interface RegionForecastView {
  at: string;
  region: string;
  days: string[];
  feeds: FeedState[];
  thresholds: WatchThresholds;
  outlook: RegionOutlook;
  provinces: ProvinceForecast[];
  rivers: RiverForecast[];
}

/** La projection d'une capacité ; `projection` est `null` quand les relevés ne suffisent pas. */
export interface CapacityProjection {
  key: ProjectedKey;
  /** Les relevés des dernières heures, dont vient le rythme. */
  past: { at: string; total: number; used: number }[];
  projection: Projection | null;
}

/** Les projections (`GET /anticipation/projections`) ; une série fermée au compte est absente. */
export interface ProjectionsView {
  at: string;
  aheadHours: number;
  series: CapacityProjection[];
}

/** Un séisme suivi, rapporté au territoire. */
export interface QuakeRow extends Quake {
  /** Le chef-lieu le plus proche, sa distance et l'intensité qui y est estimée. */
  province: string;
  region: string;
  km: number;
  intensity: number;
}

/** Les séismes du Maroc et de ses abords (`GET /anticipation/quakes`). */
export interface QuakesView {
  at: string;
  feed: FeedState;
  windowDays: number;
  /** Du plus récent au plus ancien. */
  quakes: QuakeRow[];
}

/** Un moyen à portée d'un séisme. */
export interface ExposedSite {
  kind: SiteKind;
  id: string;
  name: string;
  town: string;
  km: number;
  /** Intensité estimée au point du moyen. */
  intensity: number;
}

/** Ce qu'un séisme a pu toucher, et ce qui peut suivre (`GET /anticipation/quakes/:id`). */
export interface QuakeImpactView {
  quake: QuakeRow;
  /** Jusqu'où l'intensité estimée atteint le degré IV (largement ressenti) et le degré VI (premiers dégâts), en kilomètres. */
  reach: { felt: number; damage: number };
  provinces: ProvinceIntensity[];
  /** Les moyens où l'intensité estimée atteint le degré IV, du plus exposé au moins exposé. Une catégorie fermée au compte est absente de `kinds`. */
  sites: ExposedSite[];
  kinds: SiteKind[];
  aftershocks: AftershockOdds[];
  /** Les opérations ouvertes à moins de 150 km. */
  operations: { id: string; title: string; km: number }[];
  /** Les plans séisme en vigueur dans la région ; absents quand le compte ne lit pas les plans. */
  plans?: PlanRef[];
}

/** Région ou séisme inconnus du suivi. */
export class WatchNotFoundError extends Error {}

/** Heures de relevés rendues avec une projection, pour que la courbe ait un passé. */
const PAST_HOURS = 36;
const FELT = THRESHOLDS.intensity.yellow;
const DAMAGE = THRESHOLDS.intensity.orange;
const OPERATION_KM = 150;

interface Reading {
  board: WatchBoard;
  feeds: FeedState[];
  weather: FeedRead<{ province: string; days: DayWeather[] }[]>;
  rivers: Awaited<ReturnType<HazardFeeds["rivers"]>>;
}

@Injectable()
export class AnticipationService {
  private vigil: VigilState;
  private stop: (() => void) | null = null;

  constructor(
    @Inject(HAZARD_FEEDS) private readonly feeds: HazardFeeds,
    @Inject(TERRITORY) private readonly territory: Territory,
    @Inject(REGISTERS) private readonly registers: Registers,
    @Inject(CAPACITY_READINGS) private readonly capacity: CapacityReadings,
    @Inject(VIGIL_STORE) private readonly store: VigilStore,
    @Inject(VIGIL_ALERTS) private readonly alerts: VigilAlerts,
    @Inject(VIGIL_CLOCK) private readonly clock: VigilClock,
  ) {
    this.vigil = store.load();
  }

  /** Fait un premier passage, puis un à intervalle régulier. */
  start(): void {
    void this.round();
    this.stop ??= this.clock.every(ROUND_MINUTES * 60_000, () => void this.round());
  }

  halt(): void {
    this.stop?.();
    this.stop = null;
  }

  /** Un passage de la vigie : note ce qui a changé, prévient de ce qui monte. */
  async round(): Promise<void> {
    const { board } = await this.read();
    const next = watchRound(this.vigil, board.regions, this.clock.now().toISOString());
    if (!next.changed) return;
    this.vigil = next.state;
    this.store.save(this.vigil);
    if (next.warnings.length > 0) this.alerts.warn(next.warnings);
    this.alerts.changed();
  }

  async watch(reader: WatchReader): Promise<WatchView> {
    const { board, feeds } = await this.read();
    const sites = this.visible(reader);
    const plans = reader.plans ? this.registers.plans() : undefined;
    const regions = board.regions.map((r): RegionWatch => ({
      ...r,
      means: meansOf(sites.filter((s) => s.region === r.region), reader),
      ...(plans ? { cover: r.hazards.filter((h) => (h.level ?? 1) > 1).map((h) => ({ hazard: h.hazard, plans: plansFor(plans, h.hazard, r.region) })) } : {}),
    }));
    return {
      at: this.clock.now().toISOString(),
      days: board.days,
      feeds,
      thresholds: THRESHOLDS,
      regions,
      provinces: board.provinces,
      gaps: rankGaps(regions.flatMap((r) => gapsOf(r, board.days, r.means, plans))),
      changes: this.vigil.changes.slice(0, 40),
    };
  }

  async forecast(region: string): Promise<RegionForecastView> {
    const { board, feeds, weather, rivers } = await this.read();
    const outlook = board.regions.find((r) => r.region === region);
    if (!outlook) throw new WatchNotFoundError("Région inconnue du suivi.");
    const points = this.territory.provinces();
    const byName = new Map(board.provinces.map((p) => [p.province, p]));
    return {
      at: this.clock.now().toISOString(),
      region,
      days: board.days,
      feeds,
      thresholds: THRESHOLDS,
      outlook,
      provinces: points.filter((p) => p.region === region).map((p): ProvinceForecast => {
        const held = weather.data?.find((w) => w.province === p.name)?.days ?? [];
        return { province: p.name, ll: p.ll, days: held.filter((d) => board.days.includes(d.date)), levels: byName.get(p.name)!.days };
      }),
      rivers: (rivers.data ?? []).flatMap((r): RiverForecast[] => {
        const near = nearestProvince(r.ll, points);
        if (near?.region !== region) return [];
        return [{
          id: r.id, site: r.site, province: near.name, unit: r.unit, steps: r.steps,
          days: r.days.filter((d) => board.days.includes(d.date)).map((d) => ({ ...d, level: riverLevel(d.value, r.steps) })),
        }];
      }),
    };
  }

  projections(reader: WatchReader): ProjectionsView {
    return {
      at: this.clock.now().toISOString(),
      aheadHours: PROJECTION_RULES.aheadHours,
      series: PROJECTED.filter((key) => reader.series(key)).map((key): CapacityProjection => {
        const past = this.capacity.of(key, PAST_HOURS, reader.civil).map(({ at, total, used }) => ({ at, total, used }));
        return { key, past, projection: project(past) };
      }),
    };
  }

  async quakes(): Promise<QuakesView> {
    const read = await this.feeds.quakes();
    return {
      at: this.clock.now().toISOString(),
      feed: { source: "quakes", ok: read.ok, at: read.at },
      windowDays: QUAKE_WINDOW_DAYS,
      quakes: (read.data ?? []).map((q) => this.located(q)),
    };
  }

  async impact(id: string, reader: WatchReader): Promise<QuakeImpactView> {
    const quake = (await this.feeds.quakes()).data?.find((q) => q.id === id);
    if (!quake) throw new WatchNotFoundError("Séisme inconnu du suivi.");
    const row = this.located(quake);
    const kinds = (["hospital", "shelter", "unit"] as const).filter((k) => opens(reader, k));
    return {
      quake: row,
      reach: { felt: reachOf(quake.mag, quake.depth, FELT), damage: reachOf(quake.mag, quake.depth, DAMAGE) },
      provinces: intensities(quake, this.territory.provinces()),
      sites: this.visible(reader)
        .flatMap((s): ExposedSite[] => {
          if (!s.ll) return [];
          const km = kmBetween(quake.ll, s.ll);
          const intensity = intensityAt(quake.mag, quake.depth, km);
          return intensity < FELT ? [] : [{ kind: s.kind, id: s.id, name: s.name, town: s.town, km: Math.round(km), intensity }];
        })
        .sort((a, b) => b.intensity - a.intensity || a.km - b.km),
      kinds,
      aftershocks: aftershocks(quake, this.clock.now()),
      operations: this.registers
        .operations()
        .filter((o) => reader.reaches(o.id))
        .map((o) => ({ id: o.id, title: o.title, km: Math.round(kmBetween(quake.ll, o.ll)) }))
        .filter((o) => o.km <= OPERATION_KM)
        .sort((a, b) => a.km - b.km),
      ...(reader.plans ? { plans: plansFor(this.registers.plans(), "quake", row.region) } : {}),
    };
  }

  // --- lecture ----------------------------------------------------------------

  private async read(): Promise<Reading> {
    const [weather, rivers, quakes] = await Promise.all([this.feeds.weather(), this.feeds.rivers(), this.feeds.quakes()]);
    const board = watchBoard({ weather: weather.data, rivers: rivers.data, quakes: quakes.data }, this.territory.provinces(), this.clock.now());
    const state = (source: FeedName, r: FeedRead<unknown>): FeedState => ({ source, ok: r.ok, at: r.at });
    return { board, feeds: [state("weather", weather), state("rivers", rivers), state("quakes", quakes)], weather, rivers };
  }

  private visible(reader: WatchReader): SiteFact[] {
    return this.registers.sites().filter((s) => opens(reader, s.kind) && reader.sees(s.kind, s.id));
  }

  private located(q: Quake): QuakeRow {
    const near = nearestProvince(q.ll, this.territory.provinces())!;
    const km = kmBetween(q.ll, near.ll);
    return { ...q, province: near.name, region: near.region, km: Math.round(km), intensity: intensityAt(q.mag, q.depth, km) };
  }
}

const opens = (reader: WatchReader, kind: SiteKind): boolean => (kind === "hospital" ? reader.hospitals : kind === "shelter" ? reader.shelters : reader.units);

function meansOf(sites: readonly SiteFact[], reader: WatchReader): RegionMeans {
  const of = (kind: SiteKind) => sites.filter((s) => s.kind === kind);
  const sum = (rows: readonly SiteFact[], pick: (s: SiteFact) => number) => rows.reduce((n, s) => n + pick(s), 0);
  const out: RegionMeans = {};
  if (reader.hospitals) {
    const all = of("hospital");
    const declared = all.filter((h) => h.counted);
    out.hospitals = { sites: all.length, declared: declared.length, beds: sum(declared, (h) => h.total), free: sum(declared, (h) => h.free) };
  }
  if (reader.shelters) {
    const all = of("shelter");
    out.shelters = { sites: all.length, places: sum(all, (s) => s.total), free: sum(all, (s) => s.free) };
  }
  if (reader.units) {
    const all = of("unit");
    const ready = all.filter((u) => u.counted);
    out.units = { total: all.length, ready: ready.length, readyMen: sum(ready, (u) => u.total) };
  }
  return out;
}
