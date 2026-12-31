// ============================================================================
// IRIS — relevés de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Une station neuve n'a aucun relevé : ses courbes seraient plates pendant des
// jours. Pour la démonstration, une semaine est reconstituée à partir de
// l'état du moment : la routine d'abord, puis le séisme d'Al Haouz (INC-2616)
// qui remplit les lits et les abris et fait partir les unités, jusqu'aux
// chiffres que les registres affichent.
//
// Ces relevés portent `seeded: true` : passer à `SEED_DEMO_DATA=off` les
// retire, les relevés réels restent.
// ============================================================================

import { READING_RULES, type CapacityReading, type Load, type ReadingSeries } from "@/modules/capacity-history/domain/readings";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAYS = 7;

/** Ce que l'état du moment valait un jour ordinaire, avant le séisme. */
function routine(now: ReadingSeries): ReadingSeries {
  const lighter = (l: Load, share: number): Load => ({ total: l.total, used: Math.round(l.used * share) });
  return {
    beds: lighter(now.beds, 0.9),
    icu: lighter(now.icu, 0.82),
    // Les hôpitaux de campagne et presque tous les abris ont ouvert après le séisme.
    field: { total: 0, used: 0 },
    shelters: { total: Math.round(now.shelters.total * 0.12), used: 0 },
    morgues: { total: now.morgues.total, used: Math.min(now.morgues.used, 1) },
    units: { ready: now.units.ready + now.units.deployed, standby: now.units.standby, deployed: 0 },
    people: { ...now.people, available: now.people.available + now.people.deployed, deployed: 0 },
    vehicles: { ...now.vehicles, available: now.vehicles.available + now.vehicles.engaged, engaged: 0 },
  };
}

/** Une semaine de relevés finissant sur l'état du moment ; `eventAt` est l'heure du séisme. */
export function demoReadings(current: ReadingSeries & { civil?: ReadingSeries }, eventAt: string, now: Date): CapacityReading[] {
  const civil = current.civil && demoSeries(current.civil, eventAt, now);
  return demoSeries(current, eventAt, now).map((r, i) => ({ ...r, ...(civil ? { civil: seriesOf(civil[i]) } : {}), seeded: true }));
}

const seriesOf = ({ at: _at, ...series }: ReadingSeries & { at: string }): ReadingSeries => series;

function demoSeries(current: ReadingSeries, eventAt: string, now: Date): (ReadingSeries & { at: string })[] {
  const end = now.getTime();
  const event = Math.min(Date.parse(eventAt) || end - 12 * HOUR, end - HOUR);
  const before = routine(current);

  /** Part du chemin faite entre la routine et l'état du moment : rapide au début, puis de plus en plus lente. */
  const progress = (t: number, delayHours = 0): number => {
    const start = Math.min(event + delayHours * HOUR, end - HOUR / 2);
    if (t <= start) return 0;
    const x = (t - start) / (end - start);
    return (1 - Math.exp(-3 * x)) / (1 - Math.exp(-3));
  };
  /** Le va-et-vient d'une journée d'hôpital : plus d'entrées en fin d'après-midi, plus de sorties le matin. */
  const daily = (t: number): number => Math.sin(((t / HOUR - 11) / 24) * 2 * Math.PI) * 0.012 + Math.sin((t / HOUR / 61) * 2 * Math.PI) * 0.008;

  const mix = (from: number, to: number, p: number) => Math.round(from + (to - from) * p);
  const load = (key: "beds" | "icu" | "field" | "shelters" | "morgues", t: number, delay: number, wave = 0): Load => {
    const p = progress(t, delay);
    const total = mix(before[key].total, current[key].total, Math.min(1, p * 1.6));
    const used = mix(before[key].used, current[key].used, p) + Math.round(total * wave * (1 - (p === 0 ? 0 : p)));
    return { total, used: Math.max(0, Math.min(total, used)) };
  };
  /** Des parts dont la somme ne bouge pas : ce qui part est retiré de ce qui était prêt. */
  const move = <T extends object>(from: T, to: T, p: number, rest: keyof T): T => {
    const out = { ...to };
    const sum = Object.values(to).reduce((n: number, v) => n + (v as number), 0);
    let others = 0;
    for (const k of Object.keys(to) as (keyof T)[]) {
      if (k === rest) continue;
      const v = mix(from[k] as number, to[k] as number, p);
      out[k] = v as T[keyof T];
      others += v;
    }
    out[rest] = (sum - others) as T[keyof T];
    return out;
  };

  const times: number[] = [];
  const full = end - READING_RULES.fullHours * HOUR;
  for (let t = end - DAYS * 24 * HOUR; t < full; t += HOUR) times.push(t);
  for (let t = full; t < end - 10 * MINUTE; t += READING_RULES.everyMinutes * MINUTE) times.push(t);

  return times.map((t) => ({
    at: new Date(t).toISOString(),
    beds: load("beds", t, 0.5, daily(t)),
    icu: load("icu", t, 0.5, daily(t) * 1.6),
    field: load("field", t, 4),
    shelters: load("shelters", t, 2),
    morgues: load("morgues", t, 1.5),
    units: move(before.units, current.units, progress(t, 0.25), "ready"),
    people: move(before.people, current.people, progress(t, 0.25), "available"),
    vehicles: move(before.vehicles, current.vehicles, progress(t, 0.25), "available"),
  }));
}
