// ============================================================================
// IRIS — les relevés de capacité (domaine pur)
//
// Les registres de Capacité disent l'état du moment : des lits occupés, des
// abris pleins, des unités parties. Ils ne disent pas d'où l'on vient. Un
// relevé est une photographie chiffrée de ces registres, prise à intervalle
// régulier : la suite des relevés donne les courbes des tableaux de bord.
//
// Règles :
//   - un relevé ne garde que des TOTAUX de la station, jamais un nom, un
//     dossier ni une fiche ;
//   - un relevé par quart d'heure pendant 48 heures, puis un par heure, puis
//     plus rien au-delà de 14 jours ;
//   - deux relevés trop rapprochés n'en font qu'un : le plus récent remplace
//     le précédent (un redémarrage ne fait pas de doublon) ;
//   - à la lecture, le dernier point est toujours l'état du moment, pour que
//     la courbe s'arrête au chiffre que le registre affiche ;
//   - chaque série suit le droit de lecture du registre dont elle vient : une
//     série fermée est absente, elle n'est pas à zéro (ADR 0037).
//
// Ce fichier ne connaît ni NestJS, ni HTTP, ni stockage.
// ============================================================================

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const READING_RULES = {
  /** Entre deux relevés automatiques, en minutes. */
  everyMinutes: 15,
  /** En deçà, le nouveau relevé remplace le précédent, en minutes. */
  mergeMinutes: 5,
  /** Durée pendant laquelle chaque relevé est gardé, en heures. */
  fullHours: 48,
  /** Durée totale de conservation, en heures (14 jours). */
  keepHours: 14 * 24,
  /** Durée rendue quand la demande n'en précise pas, en heures (7 jours). */
  defaultHours: 7 * 24,
} as const;

/** Une capacité et ce qui en est pris. */
export interface Load {
  total: number;
  used: number;
}

/** L'effectif des unités selon leur disponibilité. */
export interface UnitStrength {
  ready: number;
  standby: number;
  deployed: number;
}

/** Les personnes des listes nominatives, selon leur disponibilité. */
export interface PeopleCount {
  available: number;
  deployed: number;
  rest: number;
  unavailable: number;
}

/** Les véhicules des parcs, selon leur état. */
export interface VehicleCount {
  available: number;
  engaged: number;
  maintenance: number;
  out_of_service: number;
}

/** Les séries d'un relevé. */
export interface ReadingSeries {
  /** Lits des établissements qui ont déclaré leur occupation. */
  beds: Load;
  /** Lits de réanimation des mêmes établissements. */
  icu: Load;
  /** Lits des hôpitaux de campagne ouverts. */
  field: Load;
  /** Places d'hébergement et personnes hébergées. */
  shelters: Load;
  /** Emplacements réfrigérés et corps présents ou annoncés. */
  morgues: Load;
  units: UnitStrength;
  people: PeopleCount;
  vehicles: VehicleCount;
}

/** Un relevé tel que la station le garde : toutes les séries, et l'heure. */
export interface CapacityReading extends ReadingSeries {
  at: string;
  /** La part des moyens civils : la seule qu'un compte civil lise. Absente des relevés pris avant qu'on la compte. */
  civil?: ReadingSeries;
  /** Relevé du jeu de démonstration, retiré quand il est coupé. */
  seeded?: boolean;
}

export interface ReadingsState {
  readings: CapacityReading[];
}

export const READING_KEYS = ["beds", "icu", "field", "shelters", "morgues", "units", "people", "vehicles"] as const satisfies readonly (keyof ReadingSeries)[];
export type ReadingKey = (typeof READING_KEYS)[number];

/** Un relevé tel qu'un compte le lit : les séries qui lui sont ouvertes. */
export type ReadableReading = { at: string } & Partial<ReadingSeries>;

const EMPTY: ReadingSeries = {
  beds: { total: 0, used: 0 },
  icu: { total: 0, used: 0 },
  field: { total: 0, used: 0 },
  shelters: { total: 0, used: 0 },
  morgues: { total: 0, used: 0 },
  units: { ready: 0, standby: 0, deployed: 0 },
  people: { available: 0, deployed: 0, rest: 0, unavailable: 0 },
  vehicles: { available: 0, engaged: 0, maintenance: 0, out_of_service: 0 },
};

const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/** Relit une série enregistrée : les clés attendues, en entiers positifs. */
function readCounts<T extends object>(raw: unknown, shape: T): T {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.keys(shape).map((k) => [k, count(src[k])])) as T;
}

const readSeries = (r: Partial<ReadingSeries>): ReadingSeries => ({
  beds: readCounts(r.beds, EMPTY.beds),
  icu: readCounts(r.icu, EMPTY.icu),
  field: readCounts(r.field, EMPTY.field),
  shelters: readCounts(r.shelters, EMPTY.shelters),
  morgues: readCounts(r.morgues, EMPTY.morgues),
  units: readCounts(r.units, EMPTY.units),
  people: readCounts(r.people, EMPTY.people),
  vehicles: readCounts(r.vehicles, EMPTY.vehicles),
});

/** Relit l'état enregistré ; ce qui n'est pas un relevé daté est laissé de côté. */
export function restoreReadings(raw: unknown): ReadingsState {
  const list = raw && typeof raw === "object" && Array.isArray((raw as ReadingsState).readings) ? (raw as ReadingsState).readings : [];
  const readings = list
    .filter((r): r is CapacityReading => !!r && typeof r === "object" && typeof r.at === "string" && Number.isFinite(Date.parse(r.at)))
    .map((r) => ({
      at: new Date(r.at).toISOString(),
      ...readSeries(r),
      ...(r.civil && typeof r.civil === "object" ? { civil: readSeries(r.civil) } : {}),
      ...(r.seeded ? { seeded: true } : {}),
    }))
    .sort((a, b) => a.at.localeCompare(b.at));
  return { readings };
}

/**
 * Ce qui reste d'une suite de relevés à l'heure dite : tout sur 48 heures, le
 * dernier de chaque heure au-delà, rien après 14 jours. Un relevé daté du
 * futur (horloge du serveur reculée) est écarté : il casserait la courbe.
 */
export function thinReadings(readings: readonly CapacityReading[], now: Date): CapacityReading[] {
  const t = now.getTime();
  const kept: CapacityReading[] = [];
  let hour = Number.NaN;
  for (const r of readings) {
    const at = Date.parse(r.at);
    const age = t - at;
    if (age < 0 || age > READING_RULES.keepHours * HOUR) continue;
    const h = Math.floor(at / HOUR);
    if (age > READING_RULES.fullHours * HOUR && h === hour) kept[kept.length - 1] = r;
    else kept.push(r);
    hour = h;
  }
  return kept;
}

/** Ajoute un relevé, en remplaçant le précédent s'il est trop proche, puis allège la suite. */
export function addReading(readings: readonly CapacityReading[], next: CapacityReading, now: Date): CapacityReading[] {
  const list = thinReadings(readings, now);
  const last = list[list.length - 1];
  if (last && Date.parse(next.at) - Date.parse(last.at) < READING_RULES.mergeMinutes * MINUTE) list.pop();
  return [...list, next];
}

/** La durée demandée, ramenée à ce que la station garde. */
export function readableHours(hours: number | undefined): number {
  if (hours === undefined || !Number.isFinite(hours)) return READING_RULES.defaultHours;
  return Math.min(READING_RULES.keepHours, Math.max(1, Math.round(hours)));
}

/**
 * La suite lue par un compte : les relevés de la durée demandée, puis l'état
 * du moment, réduits aux séries ouvertes. Vide quand aucune ne l'est. Un compte
 * civil (`civil`) ne reçoit que la part civile, et rien des relevés qui ne la
 * comptent pas.
 */
export function readableReadings(
  readings: readonly CapacityReading[],
  current: CapacityReading,
  hours: number,
  now: Date,
  open: (key: ReadingKey) => boolean,
  civil = false,
): ReadableReading[] {
  const keys = READING_KEYS.filter(open);
  if (keys.length === 0) return [];
  const from = now.getTime() - hours * HOUR;
  const past = thinReadings(readings, now).filter((r) => Date.parse(r.at) >= from && r.at < current.at);
  return [...past, current].flatMap((r) => {
    const series = civil ? r.civil : r;
    if (!series) return [];
    const out: ReadableReading = { at: r.at };
    for (const k of keys) Object.assign(out, { [k]: series[k] });
    return [out];
  });
}
