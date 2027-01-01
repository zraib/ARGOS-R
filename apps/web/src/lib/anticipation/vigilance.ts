// ============================================================================
// IRIS — la vigilance : types du contrat et lectures pures des écrans
//
// Le serveur dresse le tableau (ADR 0083) ; ce fichier ne fait que le lire :
// le niveau d'une région un jour donné, ce qui est couvert par un plan, ce que
// la Veille met en tête. Aucun seuil n'est réécrit ici.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { FlowLink } from "@/lib/charts/flow";

type Schemas = components["schemas"];
export type WatchView = Schemas["WatchView"];
export type RegionWatch = Schemas["RegionWatch"];
export type ProvinceOutlook = Schemas["ProvinceOutlook"];
export type HazardOutlook = Schemas["HazardOutlook"];
export type Peak = Schemas["Peak"];
export type Gap = Schemas["Gap"];
export type GapKind = Gap["kind"];
export type WatchChange = Schemas["WatchChange"];
export type FeedState = Schemas["FeedState"];
export type RegionForecastView = Schemas["RegionForecastView"];
export type ProjectionsView = Schemas["ProjectionsView"];
export type QuakesView = Schemas["QuakesView"];
export type QuakeRow = Schemas["QuakeRow"];
export type QuakeImpactView = Schemas["QuakeImpactView"];
export type HazardKind = Gap["hazard"];
export type Level = 1 | 2 | 3 | 4;
export type Measure = Peak["measure"];

/** Les aléas suivis, dans l'ordre d'affichage du serveur. */
export const HAZARDS: readonly HazardKind[] = ["quake", "flood", "rain", "wind", "cold", "heat", "fire"];
export const LEVELS: readonly Level[] = [1, 2, 3, 4];
/** À partir de là, l'aléa demande une préparation. */
export const ACT_LEVEL: Level = 3;

/** Un jour du tableau (AAAA-MM-JJ) à midi, heure du poste : il ne glisse pas au jour voisin. */
export const dayDate = (day: string): Date => new Date(`${day}T12:00:00`);

/** Le niveau d'un jour, ou le plus haut de la période sans jour choisi. */
export function levelAt(days: readonly (Level | null)[], day: number | null): Level | null {
  if (day !== null) return days[day] ?? null;
  const known = days.filter((l): l is Level => l !== null);
  return known.length === 0 ? null : (Math.max(...known) as Level);
}

/** Le niveau d'une région, tous aléas ou un seul. */
export function regionLevel(r: RegionWatch, hazard: HazardKind | null, day: number | null): Level | null {
  const days = hazard === null ? r.days : r.hazards.find((h) => h.hazard === hazard)?.days;
  return days ? levelAt(days, day) : null;
}

/**
 * Le niveau d'une province. Elle ne porte que ses aléas au-dessus du vert :
 * sans alerte, l'aléa est vert là où la région a une donnée, inconnu sinon.
 */
export function provinceLevel(p: ProvinceOutlook, region: RegionWatch | undefined, hazard: HazardKind | null, day: number | null): Level | null {
  if (hazard === null) return levelAt(p.days, day);
  const alert = p.alerts.find((a) => a.hazard === hazard);
  if (alert) return levelAt(alert.days, day);
  return region && regionLevel(region, hazard, day) !== null ? 1 : null;
}

/** Les aléas dont aucune de ces régions n'a de donnée : inconnus, pas verts. */
export const unreadHazards = (regions: readonly RegionWatch[]): HazardKind[] =>
  HAZARDS.filter((h) => regions.every((r) => regionLevel(r, h, null) === null));

/** Les régions au moins à ce niveau. */
export const regionsFrom = (regions: readonly RegionWatch[], min: Level): RegionWatch[] => regions.filter((r) => (r.level ?? 0) >= min);

/** Jour par jour, combien de régions à chaque niveau au-dessus du vert. */
export function exposure(view: WatchView): { day: string; counts: Record<2 | 3 | 4, number> }[] {
  return view.days.map((day, i) => {
    const at = (l: Level) => view.regions.filter((r) => r.days[i] === l).length;
    return { day, counts: { 2: at(2), 3: at(3), 4: at(4) } };
  });
}

/** Ce qui fait la une : la région la plus exposée et son aléa le plus grave. `null` : tout est vert. */
export function headline(regions: readonly RegionWatch[]): { region: RegionWatch; hazard: HazardOutlook; peak: Peak } | null {
  const region = regions[0];
  if (!region || (region.level ?? 1) < 2) return null;
  const hazard = [...region.hazards].filter((h) => h.peak).sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || a.peak!.date.localeCompare(b.peak!.date))[0];
  return hazard?.peak ? { region, hazard, peak: hazard.peak } : null;
}

/** Ce que les plans font d'un aléa annoncé. */
export type Cover = "triggered" | "active" | "none";
export const COVERS: readonly Cover[] = ["triggered", "active", "none"];

/** Aléa → couverture, en nombre de régions ; `null` quand le compte ne lit pas les plans. */
export function coverLinks(regions: readonly RegionWatch[]): FlowLink[] | null {
  if (regions.every((r) => !r.cover)) return null;
  const sums = new Map<string, FlowLink>();
  for (const r of regions) {
    for (const c of r.cover ?? []) {
      const to: Cover = c.plans.length === 0 ? "none" : c.plans.some((p) => p.triggered) ? "triggered" : "active";
      const key = `${c.hazard}|${to}`;
      const held = sums.get(key);
      if (held) held.value += 1;
      else sums.set(key, { from: c.hazard, to, value: 1 });
    }
  }
  return [...sums.values()];
}

/** Les plans déclenchés qui couvrent un aléa annoncé, sans doublon. */
export function triggeredPlans(regions: readonly RegionWatch[]): string[] {
  return [...new Set(regions.flatMap((r) => (r.cover ?? []).flatMap((c) => c.plans.filter((p) => p.triggered).map((p) => p.id))))];
}
