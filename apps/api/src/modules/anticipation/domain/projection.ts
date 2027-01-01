// ============================================================================
// IRIS — où va une capacité, au rythme mesuré (domaine pur)
//
// Les relevés disent combien de lits ou de places étaient pris à chaque quart
// d'heure. La droite des douze dernières heures donne un rythme, et ce rythme
// une heure de saturation. Les relevés récents pèsent plus que les anciens (la
// moitié du poids toutes les quatre heures) : un afflux qui se calme ne se
// prolonge pas comme à son début. Rien d'autre n'entre dans le calcul : pas de
// patients supposés par incident, pas de coefficient.
//
// La projection s'arrête à 24 heures, s'élargit avec le temps, et n'est pas
// rendue quand les relevés ne suffisent pas.
// ============================================================================

const HOUR = 3_600_000;

export const PROJECTION_RULES = {
  /** Heures passées dont on tire le rythme. */
  basisHours: 12,
  /** Un relevé pèse deux fois moins toutes les … heures. */
  halfLifeHours: 4,
  /** En dessous, on ne conclut pas. */
  minReadings: 6,
  minHours: 6,
  /** Jusqu'où l'on projette, en heures, et à quel pas. */
  aheadHours: 24,
  stepHours: 2,
} as const;

export interface LoadPoint {
  at: string;
  total: number;
  used: number;
}

/** Un point projeté et sa fourchette. */
export interface ProjectedPoint {
  at: string;
  value: number;
  low: number;
  high: number;
}

export interface Projection {
  /** Capacité et occupation au dernier relevé. */
  total: number;
  used: number;
  /** Rythme mesuré : unités prises (ou rendues) par heure, au dixième. */
  perHour: number;
  /** Heures de relevés dont vient ce rythme. */
  basisHours: number;
  points: ProjectedPoint[];
  /** Heure à laquelle la capacité serait pleine, si c'est avant 24 heures ; déjà pleine : l'heure du dernier relevé. */
  fullAt: string | null;
}

/** La projection d'une série, `null` quand les relevés ne suffisent pas. */
export function project(readings: readonly LoadPoint[]): Projection | null {
  const last = readings[readings.length - 1];
  if (!last || last.total <= 0) return null;
  const end = Date.parse(last.at);
  const basis = readings.filter((r) => end - Date.parse(r.at) <= PROJECTION_RULES.basisHours * HOUR);
  const hours = (end - Date.parse(basis[0].at)) / HOUR;
  if (basis.length < PROJECTION_RULES.minReadings || hours < PROJECTION_RULES.minHours) return null;

  // Moindres carrés pondérés ; le temps est compté en heures avant le dernier relevé.
  const pts = basis.map((r) => {
    const x = (Date.parse(r.at) - end) / HOUR;
    return { x, y: r.used, w: 2 ** (x / PROJECTION_RULES.halfLifeHours) };
  });
  const weight = pts.reduce((s, p) => s + p.w, 0);
  const mx = pts.reduce((s, p) => s + p.w * p.x, 0) / weight;
  const my = pts.reduce((s, p) => s + p.w * p.y, 0) / weight;
  const sxx = pts.reduce((s, p) => s + p.w * (p.x - mx) ** 2, 0);
  const slope = pts.reduce((s, p) => s + p.w * (p.x - mx) * (p.y - my), 0) / sxx;
  const spread = Math.sqrt(pts.reduce((s, p) => s + p.w * (p.y - my - slope * (p.x - mx)) ** 2, 0) / weight);
  const clamp = (v: number) => Math.round(Math.min(last.total, Math.max(0, v)));

  const points: ProjectedPoint[] = [];
  for (let h = 0; h <= PROJECTION_RULES.aheadHours; h += PROJECTION_RULES.stepHours) {
    // On part du dernier relevé, pas de la droite : la projection prolonge le chiffre affiché.
    const value = last.used + slope * h;
    const margin = 1.3 * spread * Math.sqrt(1 + 1 / weight + (h - mx) ** 2 / sxx);
    points.push({ at: new Date(end + h * HOUR).toISOString(), value: clamp(value), low: clamp(value - (h === 0 ? 0 : margin)), high: clamp(value + (h === 0 ? 0 : margin)) });
  }
  const left = last.total - last.used;
  const eta = left <= 0 ? 0 : slope > 0.01 ? left / slope : Infinity;
  return {
    total: last.total,
    used: last.used,
    perHour: Math.round(slope * 10) / 10 || 0,
    basisHours: Math.round(hours),
    points,
    fullAt: eta <= PROJECTION_RULES.aheadHours ? new Date(end + eta * HOUR).toISOString() : null,
  };
}
