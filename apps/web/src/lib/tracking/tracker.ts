// ============================================================================
// Traceurs GPS FMC920, côté écran (lot N-2)
//
// Types servis par `GET /api/tracking/trackers`, tirés du contrat OpenAPI : la
// carte, l'écran de gestion et une future fiche lisent la même forme, et c'est
// l'API qui la décrit.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];

export type TrackerTargetKind = Schemas["TrackerTargetKind"];

export const TRACKER_TARGET_KINDS: TrackerTargetKind[] = ["unit", "vehicle", "personnel", "equipment"];

export type TrackerFix = Schemas["TrackerFix"];

/** D'où viennent les positions : un boîtier FMC920 (`device`) ou le téléphone d'un compte via l'application (`app`). */
export type TrackerSource = Schemas["TrackerSource"];

export type Tracker = Schemas["Tracker"];

/**
 * Délai au-delà duquel un traceur est tenu pour MUET.
 *
 * Le FMC920 émet typiquement toutes les 30 s en mouvement et se met en veille à
 * l'arrêt : cinq minutes sans un octet ne sont pas une panne, quinze le sont.
 * Le seuil est ici, en clair, plutôt que dispersé dans les composants.
 */
export const STALE_MS = 15 * 60 * 1000;

export function isStale(t: Tracker): boolean {
  if (t.archived) return false;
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
