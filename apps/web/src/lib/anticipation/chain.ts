// ============================================================================
// IRIS — de la mesure à la décision : où la chaîne ne suit pas (pur)
//
// Une vigilance ne sert à rien si la source est muette, si personne n'a relevé
// le niveau d'alerte, ou si la région menacée n'a pas de plan. Ce fichier dit
// lequel de ces maillons ne suit pas, dans cet ordre.
// ============================================================================

import { ACT_LEVEL, regionsFrom, type FeedState, type Gap, type Level, type RegionWatch, type WatchView } from "@/lib/anticipation/vigilance";

/** Le niveau national qu'une vigilance appelle au moins : orange, la vigilance ; rouge, la vigilance renforcée. */
const CALLS: Record<Level, Level> = { 1: 1, 2: 1, 3: 2, 4: 3 };

export type ChainNews =
  /** `never` : rien en mémoire de ces sources-là ; `down` : la dernière lecture tient encore. */
  | { kind: "never" | "down"; feeds: FeedState["source"][] }
  | { kind: "level"; region: RegionWatch; level: Level }
  | { kind: "gaps"; n: number; first: Gap }
  | { kind: "ready" }
  | { kind: "calm" };

/** Les sources qui ne répondent pas. */
export const feedsDown = (feeds: readonly FeedState[]): FeedState["source"][] => feeds.filter((f) => !f.ok).map((f) => f.source);

/** Le niveau national est-il en retard sur la vigilance ? */
export const levelLags = (worst: Level | null, alert: Level): boolean => worst !== null && alert < CALLS[worst];

/** Ce que l'en-tête du schéma dit : le premier maillon qui ne suit pas. */
export function chainNews(view: WatchView, alert: Level): ChainNews {
  const feeds = feedsDown(view.feeds);
  const never = feedsDown(view.feeds.filter((f) => f.at === null));
  if (never.length > 0) return { kind: "never", feeds: never };
  if (feeds.length > 0) return { kind: "down", feeds };
  const top = view.regions[0];
  if (top?.level && levelLags(top.level, alert)) return { kind: "level", region: top, level: top.level };
  if (view.gaps.length > 0) return { kind: "gaps", n: view.gaps.length, first: view.gaps[0] };
  return { kind: regionsFrom(view.regions, ACT_LEVEL).length > 0 ? "ready" : "calm" };
}
