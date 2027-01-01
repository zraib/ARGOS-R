// ============================================================================
// IRIS — l'épreuve des moyens : ce que le scénario demande, ce que la station a
//
// Domaine pur (ADR 0100). Aucune note, aucun score : deux quantités et leur
// différence. Les règles de passage du bilan aux besoins sont écrites ici, en
// clair, et tiennent en quatre lignes :
//
//   un blessé demande un lit ;
//   une urgence absolue demande une place de réanimation (et son lit) ;
//   un mort demande un emplacement réfrigéré ;
//   une personne à héberger demande une place d'abri ;
//   les unités à engager sont POSÉES par l'auteur, comme le reste du bilan.
//
// Ce qui n'a rien déclaré n'est pas compté comme disponible, et le nombre de
// muets est rendu avec le reste : « 430 lits libres sur 12 établissements, 3
// n'ont rien déclaré » se lit autrement que « 430 lits libres ».
// ============================================================================

import type { ScenarioToll } from "@/modules/simulations/domain/scenarios";

export type MeansKind = "hospital" | "shelter" | "morgue" | "unit";

/** Un moyen de la station, tel que l'épreuve le compte. */
export interface MeansFact {
  kind: MeansKind;
  id: string;
  name: string;
  /** La ville où il se trouve : deux hôpitaux peuvent porter le même nom. */
  town?: string;
  region: string | undefined;
  /** Lits libres, places libres, ou effectif prêt. */
  free: number;
  total: number;
  /** Places de réanimation libres (hôpital). */
  freeIntensive?: number;
  /** L'établissement a déclaré son état ; sinon rien n'est compté. */
  counted: boolean;
}

/** Ce que l'épreuve mesure. */
export const TRIAL_NEEDS = ["beds", "intensive", "morgue", "shelter", "units"] as const;
export type TrialNeedKey = (typeof TRIAL_NEEDS)[number];

/** Une ligne de l'épreuve : ce qu'il faut, ce qu'il y a, ce qui manque. */
export interface TrialLine {
  key: TrialNeedKey;
  /** Ce que le bilan posé demande. */
  need: number;
  /** Disponible dans la région du scénario. */
  region: number;
  /** Disponible dans tout le pays (région comprise). */
  country: number;
  /** Ce qui manque dans la région, puis dans le pays ; 0 quand rien ne manque. */
  gapRegion: number;
  gapCountry: number;
  /** Entités comptées, et entités qui n'ont rien déclaré. */
  counted: number;
  silent: number;
}

/** Ce que l'épreuve rend : une ligne par besoin, et ce qui n'a pas pu être lu. */
export interface Trial {
  lines: TrialLine[];
  /** Registres que le compte ne lit pas : leurs lignes sont absentes, pas à zéro. */
  unread: MeansKind[];
}

/** Ce que le compte lit des registres de moyens. */
export interface MeansReach {
  hospitals: boolean;
  shelters: boolean;
  morgues: boolean;
  units: boolean;
}

const KIND_OF: Record<TrialNeedKey, MeansKind> = { beds: "hospital", intensive: "hospital", morgue: "morgue", shelter: "shelter", units: "unit" };

/** Ce que le bilan posé demande, besoin par besoin. */
export function needsOf(toll: ScenarioToll): Record<TrialNeedKey, number> {
  return {
    beds: Math.max(0, toll.injured),
    intensive: Math.max(0, toll.urgent),
    morgue: Math.max(0, toll.dead),
    shelter: Math.max(0, toll.sheltered),
    units: Math.max(0, toll.units),
  };
}

/**
 * L'épreuve : le bilan posé face aux moyens du moment. `region` est celle du
 * scénario ; un moyen sans région ne compte que pour le pays.
 */
export function trialOf(toll: ScenarioToll, means: readonly MeansFact[], region: string, reach: MeansReach): Trial {
  const needs = needsOf(toll);
  const open: Record<MeansKind, boolean> = { hospital: reach.hospitals, shelter: reach.shelters, morgue: reach.morgues, unit: reach.units };
  const lines: TrialLine[] = [];
  for (const key of TRIAL_NEEDS) {
    const kind = KIND_OF[key];
    if (!open[kind]) continue;
    const pool = means.filter((m) => m.kind === kind);
    const free = (m: MeansFact): number => freeFor(key, m);
    const inRegion = pool.filter((m) => m.region === region);
    const country = pool.reduce((n, m) => n + free(m), 0);
    const inside = inRegion.reduce((n, m) => n + free(m), 0);
    lines.push({
      key,
      need: needs[key],
      region: inside,
      country,
      gapRegion: Math.max(0, needs[key] - inside),
      gapCountry: Math.max(0, needs[key] - country),
      counted: pool.filter((m) => m.counted).length,
      silent: pool.filter((m) => !m.counted).length,
    });
  }
  const unread = (["hospital", "shelter", "morgue", "unit"] as const).filter((k) => !open[k]);
  return { lines, unread };
}

/** Ce qu'un moyen a de libre pour un besoin ; rien tant qu'il n'a pas déclaré son état. */
function freeFor(key: TrialNeedKey, m: MeansFact): number {
  if (!m.counted) return 0;
  if (key === "intensive") return Math.max(0, m.freeIntensive ?? 0);
  if (key === "units") return m.free > 0 ? 1 : 0; // une unité prête compte pour une
  return Math.max(0, m.free);
}

/** Un moyen de la région qui répond à un besoin : lequel, et ce qu'il a de libre. */
export interface TrialHolder {
  key: TrialNeedKey;
  kind: MeansKind;
  id: string;
  name: string;
  /** Sa ville, quand sa fiche la porte. */
  town?: string;
  free: number;
}

/** Une autre région qui a de quoi répondre à un besoin que la première ne couvre pas. */
export interface TrialElsewhere {
  key: TrialNeedKey;
  region: string;
  free: number;
}

/**
 * Une épreuve posée hors de toute fiche (ADR 0107) : le bilan face aux moyens,
 * puis où ils sont. `holders` nomme, pour chaque besoin demandé, les moyens de
 * la région qui y répondent, les mieux pourvus d'abord ; `elsewhere` nomme,
 * pour chaque besoin que la région ne couvre pas, les régions qui en ont le plus.
 */
export interface TrialReport {
  region: string;
  toll: ScenarioToll;
  trial: Trial;
  holders: TrialHolder[];
  elsewhere: TrialElsewhere[];
  /**
   * Le compte ne voit pas tous les moyens (un civil ne lit pas les moyens
   * militaires, ADR 0041) : « le pays » est alors ce que LUI en voit, et l'écran le dit.
   */
  partial: boolean;
}

/** Ce qu'un rapport nomme au plus par besoin : assez pour décider, pas un registre. */
export const TRIAL_REPORT_LIMITS = { holders: 5, elsewhere: 3 } as const;

/** Le rapport d'une épreuve : ses lignes, puis où sont les moyens qui y répondent. */
export function reportOf(toll: ScenarioToll, means: readonly MeansFact[], region: string, reach: MeansReach, partial = false): TrialReport {
  const trial = trialOf(toll, means, region, reach);
  const holders: TrialHolder[] = [];
  const elsewhere: TrialElsewhere[] = [];
  for (const line of trial.lines) {
    if (line.need === 0) continue;
    const kind = KIND_OF[line.key];
    const pool = means.filter((m) => m.kind === kind);
    holders.push(
      ...pool
        .filter((m) => m.region === region && freeFor(line.key, m) > 0)
        .sort((a, b) => freeFor(line.key, b) - freeFor(line.key, a) || a.name.localeCompare(b.name, "fr"))
        .slice(0, TRIAL_REPORT_LIMITS.holders)
        .map((m) => ({ key: line.key, kind, id: m.id, name: m.name, ...(m.town ? { town: m.town } : {}), free: freeFor(line.key, m) })),
    );
    if (line.gapRegion === 0) continue;
    const by = new Map<string, number>();
    for (const m of pool) {
      if (!m.region || m.region === region) continue;
      by.set(m.region, (by.get(m.region) ?? 0) + freeFor(line.key, m));
    }
    elsewhere.push(
      ...[...by]
        .filter(([, free]) => free > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
        .slice(0, TRIAL_REPORT_LIMITS.elsewhere)
        .map(([name, free]) => ({ key: line.key, region: name, free })),
    );
  }
  return { region, toll, trial, holders, elsewhere, partial };
}

/** Le scénario tient-il avec ce que le pays a ? Faux dès qu'un besoin n'est pas couvert. */
export function holds(trial: Trial): boolean {
  return trial.lines.every((l) => l.gapCountry === 0);
}
