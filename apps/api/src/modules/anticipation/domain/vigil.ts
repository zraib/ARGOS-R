// ============================================================================
// IRIS — la vigie : ce qui a changé depuis le dernier regard (domaine pur)
//
// Le tableau de vigilance dit l'état du moment. La vigie garde le niveau de
// chaque aléa par région, compare au passage suivant, et note chaque
// changement. Une montée en orange ou en rouge prévient ceux qui en répondent,
// une seule fois par épisode : on ne les prévient de nouveau que si le niveau
// dépasse celui dont ils ont déjà été prévenus, ou si l'aléa était redescendu
// au vert entre-temps.
//
// Une source muette ne change rien : le dernier niveau connu reste.
// ============================================================================

import { HAZARDS, type HazardKind, type WatchLevel } from "@/modules/anticipation/domain/hazards";
import type { Peak, RegionOutlook } from "@/modules/anticipation/domain/outlook";

/** Changements gardés, du plus récent au plus ancien. */
export const KEEP_CHANGES = 200;
/** À partir de ce niveau, une montée prévient. */
export const WARN_LEVEL: WatchLevel = 3;

/** Un niveau a changé dans une région. */
export interface WatchChange {
  /** Heure du constat (ISO 8601). */
  at: string;
  region: string;
  hazard: HazardKind;
  from: WatchLevel;
  to: WatchLevel;
  /** Le jour attendu et la province, quand le niveau n'est pas vert. */
  date?: string;
  province?: string;
}

export interface VigilState {
  /** « région|aléa » → niveau au dernier passage. */
  levels: Record<string, WatchLevel>;
  /** « région|aléa » → plus haut niveau dont on a prévenu pendant l'épisode en cours. */
  warned: Record<string, WatchLevel>;
  changes: WatchChange[];
}

export const emptyVigil = (): VigilState => ({ levels: {}, warned: {}, changes: [] });

const key = (region: string, hazard: HazardKind) => `${region}|${hazard}`;

/** Une montée dont il faut prévenir. */
export interface Warning {
  region: string;
  hazard: HazardKind;
  level: WatchLevel;
  peak: Peak;
}

/**
 * Un passage de la vigie. Le premier (rien en mémoire) prend l'état sans noter
 * de changement : il n'y a pas d'avant. Il prévient quand même de ce qui est
 * déjà en orange ou en rouge.
 */
export function watchRound(state: VigilState, regions: readonly RegionOutlook[], at: string): { state: VigilState; changed: boolean; warnings: Warning[] } {
  const levels = { ...state.levels };
  const warned = { ...state.warned };
  const fresh: WatchChange[] = [];
  const warnings: Warning[] = [];
  let moved = false;
  for (const r of regions) {
    for (const h of r.hazards) {
      if (h.level === null) continue;
      const k = key(r.region, h.hazard);
      const before = levels[k];
      if (before !== h.level) {
        levels[k] = h.level;
        moved = true;
        if (before !== undefined) {
          fresh.push({ at, region: r.region, hazard: h.hazard, from: before, to: h.level, ...(h.peak ? { date: h.peak.from, province: h.peak.province } : {}) });
        }
      }
      if (h.level === 1) {
        if (warned[k] !== undefined) moved = true;
        delete warned[k];
      } else if (h.level >= WARN_LEVEL && h.level > (warned[k] ?? 1) && h.peak) {
        warned[k] = h.level;
        moved = true;
        warnings.push({ region: r.region, hazard: h.hazard, level: h.level, peak: h.peak });
      }
    }
  }
  if (!moved) return { state, changed: false, warnings: [] };
  fresh.sort((a, b) => b.to - a.to || a.region.localeCompare(b.region, "fr"));
  return { state: { levels, warned, changes: [...fresh, ...state.changes].slice(0, KEEP_CHANGES) }, changed: true, warnings };
}

const isLevel = (v: unknown): v is WatchLevel => v === 1 || v === 2 || v === 3 || v === 4;

/** Relit l'état enregistré ; ce qui est illisible est laissé de côté. */
export function restoreVigil(raw: unknown): VigilState {
  if (!raw || typeof raw !== "object") return emptyVigil();
  const r = raw as Partial<VigilState>;
  const table = (t: unknown) => Object.fromEntries(Object.entries(t && typeof t === "object" ? t : {}).filter(([, v]) => isLevel(v))) as Record<string, WatchLevel>;
  const changes = (Array.isArray(r.changes) ? r.changes : []).filter(
    (c): c is WatchChange =>
      !!c && typeof c === "object" && typeof c.at === "string" && Number.isFinite(Date.parse(c.at)) && typeof c.region === "string" && HAZARDS.includes(c.hazard) && isLevel(c.from) && isLevel(c.to),
  );
  return { levels: table(r.levels), warned: table(r.warned), changes: changes.slice(0, KEEP_CHANGES) };
}
