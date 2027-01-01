// ============================================================================
// IRIS — ports de l'anticipation : les sources d'aléas, les registres de la
// station, la mémoire de la vigie, ceux qu'elle prévient, l'heure
// ============================================================================

import type { ProvinceWeather, RiverOutlook } from "@/modules/anticipation/domain/outlook";
import type { Quake } from "@/modules/anticipation/domain/quakes";
import type { LoadPoint } from "@/modules/anticipation/domain/projection";
import type { PlanFact } from "@/modules/anticipation/domain/readiness";
import type { ProvincePoint } from "@/modules/anticipation/domain/territory";
import type { VigilState, Warning } from "@/modules/anticipation/domain/vigil";

/** La lecture d'une source : ce qu'elle a donné, quand, et si elle répond encore. */
export interface FeedRead<T> {
  /** Faux : la dernière relecture a échoué ; `data` est alors le dernier état connu, ou `null`. */
  ok: boolean;
  /** Heure de la donnée servie (ISO 8601). */
  at: string | null;
  data: T | null;
}

/** Les trois sources d'aléas. Aucune ne lève : une panne se dit dans la réponse. */
export interface HazardFeeds {
  weather(): Promise<FeedRead<ProvinceWeather[]>>;
  rivers(): Promise<FeedRead<RiverOutlook[]>>;
  /** Le Maroc et ses abords, sur la période suivie, du plus récent au plus ancien. */
  quakes(): Promise<FeedRead<Quake[]>>;
}
export const HAZARD_FEEDS = Symbol("HAZARD_FEEDS");

/** Le référentiel des provinces. */
export interface Territory {
  provinces(): readonly ProvincePoint[];
}
export const TERRITORY = Symbol("TERRITORY");

export type SiteKind = "hospital" | "shelter" | "unit";

/** Un moyen de la station, à sa place. */
export interface SiteFact {
  kind: SiteKind;
  id: string;
  name: string;
  /** Ville de rattachement. */
  town: string;
  region: string | undefined;
  /** [lng, lat] */
  ll: [number, number] | undefined;
  /** Lits, places ou effectif. */
  total: number;
  /** Lits ou places libres ; effectif prêt pour une unité. */
  free: number;
  /** Hôpital : a déclaré son occupation. Unité : prête. Abri : toujours vrai. */
  counted: boolean;
}

/** Une opération ouverte, pour la relier à un séisme. */
export interface OperationFact {
  id: string;
  title: string;
  ll: [number, number];
}

/** Les registres de la station, lus au moment de l'appel. */
export interface Registers {
  sites(): readonly SiteFact[];
  plans(): readonly PlanFact[];
  operations(): readonly OperationFact[];
}
export const REGISTERS = Symbol("REGISTERS");

/** Les séries de capacité que l'on projette. */
export const PROJECTED = ["beds", "icu", "shelters", "morgues"] as const;
export type ProjectedKey = (typeof PROJECTED)[number];

/** Les relevés de capacité, déjà réduits à ce que le compte peut lire. */
export interface CapacityReadings {
  of(key: ProjectedKey, hours: number, civil: boolean): readonly LoadPoint[];
}
export const CAPACITY_READINGS = Symbol("CAPACITY_READINGS");

/** Où la vigie garde les niveaux et les changements. */
export interface VigilStore {
  load(): VigilState;
  save(state: VigilState): void;
}
export const VIGIL_STORE = Symbol("VIGIL_STORE");

/** Ceux que la vigie prévient, et les postes ouverts qui relisent le tableau. */
export interface VigilAlerts {
  warn(warnings: readonly Warning[]): void;
  changed(): void;
}
export const VIGIL_ALERTS = Symbol("VIGIL_ALERTS");

/** L'heure du serveur, et un rappel régulier. */
export interface VigilClock {
  now(): Date;
  /** Appelle `fn` toutes les `ms` ; rend de quoi arrêter. */
  every(ms: number, fn: () => void): () => void;
}
export const VIGIL_CLOCK = Symbol("VIGIL_CLOCK");
