// ============================================================================
// IRIS — de la fiche d'un abri à son plan de site (ADR 0038)
//
// `planShelter` est PUR et déterministe : même fiche, même plan. Il ne dit
// jamais plus que la fiche. Ce qui vient d'elle : le type, le nombre et la
// taille des tentes, la capacité, les hébergés et leurs âges, l'encadrement,
// l'approvisionnement, les besoins. Ce qui est calculé : l'implantation type,
// les services au repère Sphère, la répartition par tente ou par salle.
// ============================================================================

import { planBuilding } from "./building";
import { planCamp } from "./camp";
import { boundsOf, extent, seeded } from "./geometry";
import { fillPlaces, placeFigures } from "./people";
import { markToiletsNow, missingServices, siteSizing } from "./services";
import type { ShelterConfig, SiteForm, SitePlan } from "./types";

export * from "./types";
export * from "./present";
export { DRAW_LIMITS, SITE_NORMS, STOREY_M } from "./norms";
export { tentModel, doorstep } from "./camp";
export { boundsOf, clamp, extent, placeBeds, toSite } from "./geometry";
export { HALL_LOBBY, isSportsSite } from "./building";
export { DEFAULT_LL, atHour, daylight, hourInMorocco, sunPosition } from "./sun";

export function siteForm(c: Pick<ShelterConfig, "kind" | "building">): SiteForm {
  if (c.kind === "tentes") return "camp";
  if (c.kind !== "dur") return "unknown";
  if (c.building === "dedie") return "residence";
  if (c.building === "ecole" || c.building === "college" || c.building === "lycee") return "school";
  return "hall";
}

export function planShelter(c: ShelterConfig): SitePlan {
  const form = siteForm(c);
  const camp = form === "camp";
  // Un camp tient sa capacité de ses tentes ; le serveur fait le même calcul.
  const capacity = camp && c.tents && c.perTent ? c.tents * c.perTent : Math.max(0, c.capacity);
  const conf: ShelterConfig = { ...c, capacity, occupants: Math.max(0, c.occupants) };
  const sizing = siteSizing(conf);
  const rnd = seeded(`${c.id}|${form}`);
  const base = camp ? planCamp(conf, sizing) : planBuilding(conf, sizing);
  const { site } = base;

  const overflow = Math.max(0, conf.occupants - capacity);
  // Les hébergés des places qu'on ne dessine pas ne se reversent pas dans les autres.
  const drawnBeds = base.places.reduce((s, p) => s + p.beds, 0);
  const share = capacity > 0 ? Math.min(1, drawnBeds / capacity) : 0;
  fillPlaces(base.places, base.groups, Math.round(Math.min(conf.occupants, capacity) * share));
  markToiletsNow(base.services, sizing.toilets.now);

  const gateX = base.roads[0].x;
  const court = { x: gateX, z: site.d / 2 - 4, w: Math.min(26, site.w - 8), d: 3.5 };
  const { figures, perFigure } = placeFigures(conf, base.places, base.walk, court, rnd);

  // Des arbres dans l'enceinte aux places prévues, d'autres tout autour.
  const trees: SitePlan["trees"] = base.shade
    .filter((p) => Math.abs(p.x) < site.w / 2 - 1.5 && Math.abs(p.z) < site.d / 2 - 1.5)
    .filter((p) => !base.services.some((s) => Math.abs(s.x - p.x) < extent(s).w / 2 + 1.6 && Math.abs(s.z - p.z) < extent(s).d / 2 + 1.6))
    .filter((p) => !base.places.some((s) => Math.abs(s.x - p.x) < extent(s).w / 2 + 1.8 && Math.abs(s.z - p.z) < extent(s).d / 2 + 1.8))
    .filter((p) => !base.masts.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < 1.5))
    .map((p) => ({ ...p, size: 0.85 + rnd() * 0.35, tall: false }));
  const around = Math.round(14 + (site.w + site.d) / 12);
  for (let i = 0; i < around; i++) {
    const side = Math.floor(rnd() * 3); // nord, est, ouest : le sud reste ouvert sur la route
    const off = 3 + rnd() * 6;
    const x = side === 0 ? (rnd() - 0.5) * (site.w + 14) : (side === 1 ? 1 : -1) * (site.w / 2 + off);
    const z = side === 0 ? -site.d / 2 - off : (rnd() - 0.5) * site.d;
    trees.push({ x, z, size: 0.8 + rnd() * 0.7, tall: rnd() < 0.4 });
  }

  return {
    form,
    building: form === "camp" || form === "unknown" ? null : (c.building ?? "autre"),
    name: c.nom,
    code: c.id,
    site,
    gateX,
    levels: "levels" in base ? base.levels : 1,
    tent: "tent" in base ? base.tent : null,
    tents: "wanted" in base ? { count: base.wanted, recorded: !!c.tents } : null,
    places: base.places,
    groups: base.groups,
    wings: "wings" in base ? base.wings : [],
    halls: "halls" in base ? base.halls : [],
    services: base.services,
    masts: base.masts,
    roads: base.roads,
    pitch: "pitch" in base ? base.pitch : null,
    trees,
    figures,
    perFigure,
    sizing,
    capacity,
    occupants: conf.occupants,
    overflow,
    drawnBeds,
    missing: missingServices(conf.needItems),
    supplies: c.supplies,
  };
}

/** L'enveloppe de tout ce qui est bâti ou monté : ce que la caméra doit cadrer. */
export const planBounds = (plan: SitePlan) => boundsOf([...plan.places, ...plan.services, ...plan.wings, ...plan.halls]);
