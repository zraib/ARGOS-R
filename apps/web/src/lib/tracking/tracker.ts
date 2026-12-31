// ============================================================================
// Traceurs GPS et téléphones suivis, côté écran (lot N-2, ADR 0067)
//
// Types servis par `GET /api/tracking/trackers`, tirés du contrat OpenAPI : la
// carte et l'écran de gestion lisent la même forme, et c'est l'API qui la décrit.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];

export type TrackerTargetKind = Schemas["TrackerTargetKind"];

export const TRACKER_TARGET_KINDS: TrackerTargetKind[] = ["unit", "vehicle", "personnel", "equipment"];

export type TrackerFix = Schemas["TrackerFix"];

/** D'où viennent les positions : un boîtier FMC920 (`device`) ou le téléphone d'un compte via l'application (`app`). */
export type TrackerSource = Schemas["TrackerSource"];

export type Tracker = Schemas["TrackerView"];

/**
 * Délai au-delà duquel un traceur est tenu pour MUET.
 *
 * Le FMC920 émet typiquement toutes les 30 s en mouvement et se met en veille à
 * l'arrêt : cinq minutes sans un octet ne sont pas une panne, quinze le sont.
 * Le seuil est ici, en clair, plutôt que dispersé dans les composants.
 */
export const STALE_MS = 15 * 60 * 1000;

/** Rythme de relecture de la liste ; un boîtier en mouvement émet toutes les 30 s. */
export const TRACKERS_POLL_MS = 20_000;

export function isStale(t: Tracker): boolean {
  if (t.archived) return false;
  // Un téléphone dont le partage est arrêté n'est pas muet : personne n'attend de lui.
  if (t.source === "app" && !t.last) return false;
  if (!t.lastSeenAt) return true;
  return Date.now() - new Date(t.lastSeenAt).getTime() > STALE_MS;
}

/** Ancienneté du dernier contact, en clair : « 2 min », « 3 h », « 4 j ». */
export function contactAge(t: Tracker): string {
  if (!t.lastSeenAt) return "—";
  const s = Math.max(0, Math.round((Date.now() - new Date(t.lastSeenAt).getTime()) / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} j`;
}

/** Le nom de ce qui est suivi : celui que son registre lui donne, sinon le nom d'usage du traceur. */
export const trackedName = (t: Tracker): string => t.means?.label || t.label;

/** Où en est ce qui est suivi : il roule, il est arrêté, ou sa position est trop vieille pour le dire. */
export type Motion = "moving" | "stopped" | "old";
/** En deçà, le récepteur dérive sur place : ce n'est pas un déplacement. */
const MOVING_KMH = 3;
/** Au-delà d'un jour, la position n'aide plus personne : elle quitte la carte, le registre la garde. */
export const ON_MAP_MS = 24 * 3_600_000;

export type Located = Tracker & { last: TrackerFix };

export function motionOf(t: Located, now = Date.now()): Motion {
  if (now - t.last.at > STALE_MS) return "old";
  return t.last.speedKmh >= MOVING_KMH ? "moving" : "stopped";
}

/** Ce que la carte montre : en service, et localisé depuis moins d'un jour. */
export const onMap = (t: Tracker, now = Date.now()): t is Located => !t.archived && !!t.last && now - t.last.at <= ON_MAP_MS;
