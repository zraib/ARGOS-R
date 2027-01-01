// ============================================================================
// IRIS — l'épreuve des moyens posée hors de toute fiche (ADR 0107)
//
// Une région, un bilan qui s'y ajouterait : le serveur rend ce qu'il demande,
// ce que la région a de libre, ce que le pays a, où sont les moyens et quelles
// régions peuvent renforcer (`/scenarios/trial`). Rien n'est gardé, rien n'est
// noté. Ce fichier ne fait que lire une adresse, écrire une question et mettre
// le rapport dans l'ordre où l'écran le montre.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import { SCENARIO_LIMITS, TRIAL_NEEDS, type ScenarioToll, type TrialLine, type TrialNeedKey } from "@/lib/scenarios";

type Schemas = components["schemas"];
/** Le rapport tel que `/scenarios/trial` le sert. */
export type TrialReport = Schemas["TrialReport"];
export type TrialHolder = TrialReport["holders"][number];
export type TrialElsewhere = TrialReport["elsewhere"][number];
export type MeansKind = TrialHolder["kind"];

/** Les cinq nombres d'un bilan, dans l'ordre où on les pose. */
export const TOLL_KEYS = ["injured", "urgent", "dead", "sheltered", "units"] as const;
export type TollKey = (typeof TOLL_KEYS)[number];

export const NO_TOLL: ScenarioToll = { injured: 0, urgent: 0, dead: 0, sheltered: 0, units: 0 };

/** Ce qu'on demande : une région, et le bilan qui s'y ajouterait. */
export interface TrialQuestion {
  region: string | null;
  toll: ScenarioToll;
}

export const TRIAL_PATH = "/simulation/epreuve";

/** Un nombre saisi, ramené dans les bornes que le serveur accepte. */
export function tollValue(key: TollKey, raw: string | number | null | undefined): number {
  const n = typeof raw === "number" ? raw : Number(String(raw ?? "").replace(/[^\d]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(key === "units" ? SCENARIO_LIMITS.units : SCENARIO_LIMITS.toll, Math.round(n));
}

/** La question qu'une adresse porte ; une région que la station ne connaît pas est ignorée. */
export function questionOf(params: { get(name: string): string | null }, regions: readonly string[]): TrialQuestion {
  const region = params.get("region");
  const toll = { ...NO_TOLL };
  for (const k of TOLL_KEYS) toll[k] = tollValue(k, params.get(k));
  return { region: region && regions.includes(region) ? region : null, toll };
}

/** Ce que l'adresse garde de la question : la région, et les seuls nombres posés. */
export function searchOf(q: TrialQuestion): string {
  const p = new URLSearchParams();
  if (q.region) p.set("region", q.region);
  for (const k of TOLL_KEYS) if (q.toll[k] > 0) p.set(k, String(q.toll[k]));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** L'adresse de l'épreuve d'un bilan dans une région : depuis une fiche, depuis un lien partagé. */
export function trialHref(region: string | null, toll: ScenarioToll = NO_TOLL): string {
  return `${TRIAL_PATH}${searchOf({ region, toll })}`;
}

/** Ce que le serveur refuserait : les urgences absolues sont comprises dans les blessés. */
export function flawOf(toll: ScenarioToll): "urgent" | null {
  return toll.urgent > toll.injured ? "urgent" : null;
}

/** La question telle que le serveur la lit. */
export function queryOf(region: string, toll: ScenarioToll): { region: string } & Partial<Record<TollKey, number>> {
  const q: { region: string } & Partial<Record<TollKey, number>> = { region };
  for (const k of TOLL_KEYS) if (toll[k] > 0) q[k] = toll[k];
  return q;
}

/** Deux questions sont-elles la même ? */
export function sameQuestion(a: TrialQuestion, b: TrialQuestion): boolean {
  return a.region === b.region && TOLL_KEYS.every((k) => a.toll[k] === b.toll[k]);
}

/**
 * Ce que le rapport conclut. `empty` : aucun bilan posé, le tableau dit ce qui
 * est libre. `holds` : la région couvre tout. `region` : il faut un renfort,
 * et le pays l'a. `country` : un besoin au moins dépasse ce que le pays a.
 */
export type TrialVerdict = "empty" | "holds" | "region" | "country";

export function verdictOf(report: TrialReport): TrialVerdict {
  const asked = report.trial.lines.filter((l) => l.need > 0);
  if (asked.length === 0) return "empty";
  if (asked.some((l) => l.gapCountry > 0)) return "country";
  if (asked.some((l) => l.gapRegion > 0)) return "region";
  return "holds";
}

/** Un besoin demandé, avec les moyens de la région qui y répondent. */
export interface NeedHolders {
  line: TrialLine;
  holders: TrialHolder[];
  /** Ce que les autres moyens de la région ont de libre, au-delà de ceux qui sont nommés. */
  rest: number;
}

/** Les besoins demandés, dans l'ordre de l'épreuve, chacun avec les moyens nommés. */
export function holdersOf(report: TrialReport): NeedHolders[] {
  return TRIAL_NEEDS.flatMap((key: TrialNeedKey) => {
    const line = report.trial.lines.find((l) => l.key === key);
    if (!line || line.need === 0) return [];
    const holders = report.holders.filter((h) => h.key === key);
    return [{ line, holders, rest: Math.max(0, line.region - holders.reduce((n, h) => n + h.free, 0)) }];
  });
}

/** Un besoin que la région ne couvre pas, avec les régions qui peuvent la renforcer. */
export interface NeedReinforcement {
  line: TrialLine;
  regions: TrialElsewhere[];
  /** Ce qui manquerait encore une fois ces régions mises à contribution. */
  left: number;
}

/** Les besoins que la région ne couvre pas, dans l'ordre de l'épreuve. */
export function reinforcementsOf(report: TrialReport): NeedReinforcement[] {
  return TRIAL_NEEDS.flatMap((key: TrialNeedKey) => {
    const line = report.trial.lines.find((l) => l.key === key);
    if (!line || line.need === 0 || line.gapRegion === 0) return [];
    const regions = report.elsewhere.filter((e) => e.key === key);
    return [{ line, regions, left: Math.max(0, line.gapRegion - regions.reduce((n, e) => n + e.free, 0)) }];
  });
}

/** La ville à écrire sous le nom d'un moyen ; rien quand le nom la dit déjà (« Escadron du Train — Marrakech »). */
export function townNote(h: Pick<TrialHolder, "name" | "town">): string | undefined {
  const town = h.town?.trim();
  if (!town) return undefined;
  const plain = (x: string) => x.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return plain(h.name).includes(plain(town)) ? undefined : town;
}

/** Où s'ouvre la fiche d'un moyen nommé. */
export function holderHref(h: Pick<TrialHolder, "kind" | "id">): string {
  const id = encodeURIComponent(h.id);
  if (h.kind === "hospital") return `/capacite/hospinet?hopital=${id}`;
  if (h.kind === "shelter") return `/capacite/abris?abri=${id}`;
  if (h.kind === "morgue") return `/capacite/morgue?site=${id}`;
  return `/capacite/opsnet?unite=${id}`;
}
