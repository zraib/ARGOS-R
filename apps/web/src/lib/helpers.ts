// ============================================================================
// ARGOS — utilitaires de présentation
// Fonctions pures partagées par les écrans : libellés de taxonomie, mappage des
// badges, couleurs d'occupation, et les transformations SVG Maroc ⇄ lng/lat
// utilisées par la mini-carte et l'assistant de signalement.
// ============================================================================

import type { Dict } from "@/lib/i18n/translations";
import type {
  IncidentStatus,
  IncidentType,
  IncidentTypeDef,
  Lang,
  NrbcFamily,
  Severity,
  SubIncidentTypeDef,
  UnitReadiness,
} from "@/lib/types";
import type { BadgeType } from "@/components/ui/Badge";
import type { Tone } from "@/components/ui/Pill";
import type { HazardKind } from "@/lib/hazard/pictograms";

/** Icône de repli (triangle d'alerte) pour un type absent du catalogue. */
export const TYPE_FALLBACK_ICON =
  "M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z";

/**
 * Libellé d'un type d'incident dans la langue active, résolu depuis le
 * catalogue paramétrable servi par l'API (/incident-types).
 */
export function typeLabel(type: IncidentType, types: IncidentTypeDef[], lang: Lang): string {
  return types.find((x) => x.id === type)?.labels[lang] ?? type;
}

/** Libellé d'un sous-type d'incident dans la langue active (catalogue API). */
export function subTypeLabel(type: string, types: SubIncidentTypeDef[], lang: Lang): string {
  return types.find((x) => x.id === type)?.labels[lang] ?? type;
}

/** Icône (tracé SVG) d'un type d'incident depuis le catalogue. */
export function typeIcon(type: IncidentType, types: IncidentTypeDef[]): string {
  return types.find((x) => x.id === type)?.icon ?? TYPE_FALLBACK_ICON;
}

/** Les trois gravités, de la plus lourde à la plus légère : l'ordre de tout choix et de tout filtre. */
export const SEVERITIES: readonly Severity[] = ["high", "medium", "low"];

export function sevBadge(sev: Severity, t: Dict): { type: BadgeType; label: string } {
  return {
    type: sev,
    label: sev === "high" ? t.sev_high : sev === "medium" ? t.sev_med : t.sev_low,
  };
}

export function nrbcFamilyLabel(family: NrbcFamily, t: Dict): string {
  return { N: t.nrbc_fam_n, R: t.nrbc_fam_r, B: t.nrbc_fam_b, C: t.nrbc_fam_c }[family];
}

export function stBadge(st: IncidentStatus, t: Dict): { type: BadgeType; label: string } {
  // « En cours » est une information (bleu) : le vert dit un état nominal, et
  // un incident en cours à côté d'une gravité critique n'en est pas un.
  if (st === "prog") return { type: "info", label: t.st_prog };
  if (st === "open") return { type: "on_hold", label: t.st_open };
  return { type: "completed", label: t.st_closed };
}

/**
 * Disponibilité d'une unité : UN vocabulaire et UNE palette pour tous les
 * écrans. Prête : vert. En alerte : ambre. Déployée : bleu — une information,
 * pas une alerte : l'unité travaille, elle n'est pas en défaut.
 */
export const DISPO_TONE: Record<UnitReadiness, Tone> = { ready: "green", standby: "amber", deployed: "blue" };
/** Aplat de la même palette, pour une barre ou un point. */
export const DISPO_FILL: Record<UnitReadiness, string> = { ready: "bg-emerald-500", standby: "bg-amber-500", deployed: "bg-blue-500" };

export function dispoLabel(dispo: UnitReadiness, t: Dict): string {
  return dispo === "ready" ? t.u_ready : dispo === "deployed" ? t.u_deployed : t.u_standby;
}

export function dispoBadge(dispo: UnitReadiness, t: Dict): { type: BadgeType; label: string } {
  const type: Record<UnitReadiness, BadgeType> = { ready: "active", deployed: "info", standby: "on_hold" };
  return { type: type[dispo], label: dispoLabel(dispo, t) };
}

/**
 * Couleur de la barre d'occupation : vert < 75 %, ambre 75–91 %, rouge ≥ 92 %.
 * Mêmes seuils que les états écrits d'Hospinet et d'OPSnet (« tendu »,
 * « saturé ») : une barre ne doit pas virer au rouge avant le mot. L'or est
 * l'accent de l'interface, jamais un état.
 */
export function occBarClass(pct: number): string {
  if (pct >= 92) return "bg-danger-500";
  if (pct >= 75) return "bg-amber-500";
  return "bg-emerald-500";
}

/**
 * Part de `n` dans `total`, en % arrondi — `null` quand le total est nul ou
 * invalide (évite d'afficher « NaN% » sur un écran sans données).
 */
export function sharePct(n: number, total: number): number | null {
  if (!Number.isFinite(n) || !Number.isFinite(total) || total <= 0) return null;
  return Math.round((n / total) * 100);
}

/** Remplissage du marqueur d'incident selon gravité / état clôturé. */
export function incidentFill(sev: Severity, closed: boolean): string {
  if (closed) return "#6B7280";
  return sev === "high" ? "#EF4444" : sev === "medium" ? "#F59E0B" : "#9CA3AF";
}

// --- Silhouette du Maroc (viewport SVG) ⇄ coordonnées géographiques ------

export function svgToLL(x: number, y: number): [number, number] {
  return [-17 + (x / 430) * 16, 36 - ((y - 40) / 650) * 15];
}

/** Transformation inverse : géographique [lng, lat] → coordonnées SVG. */
export function llToSvg(ll: [number, number]): { x: number; y: number } {
  return { x: Math.round(((ll[0] + 17) * 430) / 16), y: Math.round(40 + ((36 - ll[1]) * 650) / 15) };
}

export function svgLatLon(x: number, y: number): string {
  const lat = 36 - ((y - 40) / 650) * 15;
  const lon = -17 + (x / 430) * 16;
  return `${lat.toFixed(3)}° N · ${Math.abs(lon).toFixed(3)}° W`;
}

/**
 * Libellé traduit d'un pictogramme de danger.
 *
 * Le `ref` porté par la géométrie est une référence de classe en français : il
 * sert de repli, mais un `aria-label` doit être dans la langue de l'utilisateur
 * — c'est le seul contenu du pictogramme pour qui ne le voit pas.
 */
export function hazardLabel(kind: HazardKind, t: Dict): string {
  const map: Record<HazardKind, string> = {
    toxic: t.hz_toxic,
    radioactive: t.hz_radioactive,
    biohazard: t.hz_biohazard,
    drum: t.hz_drum,
  };
  return map[kind];
}
