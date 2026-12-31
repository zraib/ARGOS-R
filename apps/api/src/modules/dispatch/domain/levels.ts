// ============================================================================
// IRIS — le chemin d'une demande : qui la tient, à qui elle monte, quand on alerte
//
// Règles pures (réponses 57 et 60 à 63 du commandement, 31 décembre 2026, ADR 0045) :
//
//   militaire   PC tactique → PC FAR → COIA : chacun la règle ou la transmet ;
//   civile      PC opérationnel, qui en fait une demande de concours s'il faut
//               des militaires ;
//   hôpital de campagne   son hôpital de rattachement d'abord.
//
// Une demande est TOUJOURS à un niveau et un seul : c'est lui qui répond. Un
// niveau au-dessus peut répondre à sa place, jamais un niveau en dessous. Quand
// personne ne répond, IRIS alerte le niveau au-dessus, sans lui retirer la main.
// ============================================================================

import type { NeedKind, NeedSide, NeedUrgency } from "@/modules/dispatch/domain/needs";

/** Où une demande attend : hôpital de rattachement, PC tactique, PC FAR, COIA, PC opérationnel. */
export const NEED_LEVELS = ["hospital", "pct", "far", "coia", "pco"] as const;
export type NeedLevel = (typeof NEED_LEVELS)[number];

/** La cellule qui traite, à chaque niveau : elle découle de la nature de la demande. */
export const NEED_CELLS = ["operations", "logistics", "medical"] as const;
export type NeedCell = (typeof NEED_CELLS)[number];

/** Les postes installés pour l'incident : la demande ne monte pas vers un poste qui n'existe pas. */
export interface CommandPosts {
  tactical: boolean;
  far: boolean;
}

/** « Médical au Soutien médical, vivres et matériel à la logistique, unités aux opérations. » */
export function cellOf(kind: NeedKind): NeedCell {
  if (kind === "unit") return "operations";
  return kind === "evac" || kind === "medical" ? "medical" : "logistics";
}

/** Le premier PC militaire d'une demande venue du terrain. */
export function groundEntry(posts: CommandPosts): NeedLevel {
  return posts.tactical ? "pct" : commandEntry(posts);
}

/** Le PC militaire qui affecte : le PC FAR s'il est activé, le COIA sinon. */
export function commandEntry(posts: CommandPosts): NeedLevel {
  return posts.far ? "far" : "coia";
}

/** Où va la demande d'une entité : son hôpital de rattachement si elle en a un, sinon le PC de son côté. */
export function entityEntry(side: NeedSide, attached: boolean, posts: CommandPosts): NeedLevel {
  if (attached) return "hospital";
  return side === "civil" ? "pco" : groundEntry(posts);
}

/**
 * À qui ce niveau transmet, en un clic ; `null` au sommet. `side` est celui de
 * la demande à ce moment : il dit de quel réseau est l'hôpital de rattachement.
 */
export function levelAbove(level: NeedLevel, side: NeedSide, posts: CommandPosts): NeedLevel | null {
  switch (level) {
    case "hospital":
      return side === "civil" ? "pco" : groundEntry(posts);
    case "pct":
    case "pco":
      return commandEntry(posts);
    case "far":
      return "coia";
    case "coia":
      return null;
  }
}

/** Le côté qui répond à ce niveau ; un hôpital répond pour le sien. */
export function sideOfLevel(level: NeedLevel, hospitalSide: NeedSide): NeedSide {
  if (level === "hospital") return hospitalSide;
  return level === "pco" ? "civil" : "military";
}

/** La chaîne militaire, du terrain au sommet. */
const CHAIN: readonly NeedLevel[] = ["pct", "far", "coia"];

/** Ce poste répond-il à une demande qui attend à ce niveau ? Le niveau lui-même, ou un niveau au-dessus de lui. */
export function answersAt(mine: NeedLevel, level: NeedLevel, side: NeedSide): boolean {
  if (mine === level) return true;
  if (level === "hospital") return side === "civil" ? mine === "pco" : CHAIN.includes(mine);
  return CHAIN.includes(level) && CHAIN.indexOf(mine) > CHAIN.indexOf(level);
}

/** « Après 15 minutes pour une urgence haute, 60 minutes pour le reste. » */
export const ALERT_AFTER_MIN: Readonly<Record<NeedUrgency, number>> = { urgent: 15, high: 60, medium: 60 };

/** L'heure à laquelle IRIS alerte le niveau au-dessus, si personne n'a répondu d'ici là. */
export function alertAt(need: { urgency: NeedUrgency; since: string }): string {
  return new Date(Date.parse(need.since) + ALERT_AFTER_MIN[need.urgency] * 60_000).toISOString();
}
