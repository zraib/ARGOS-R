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
import { planHybrid } from "./hybrid";
import { layoutForm, planLayout } from "./layout";
import { boundsOf, extent, seeded } from "./geometry";
import { fillPlaces, placeFigures } from "./people";
import { markToiletsNow, missingServices, siteSizing } from "./services";
import type { Rect, ShelterConfig, SiteForm, SitePlan } from "./types";

export * from "./types";
export * from "./present";
export * from "./parts";
export * from "./layout";
export * from "./editor";
export * from "./drawing";
export { DRAW_LIMITS, SITE_NORMS, STOREY_M } from "./norms";
export { tentModel, doorstep } from "./camp";
export { boundsOf, clamp, extent, placeBeds, toSite } from "./geometry";
export { HALL_LOBBY, isSportsSite } from "./building";
export { DEFAULT_LL, atHour, daylight, hourInMorocco, sunPosition } from "./sun";

export function siteForm(c: Pick<ShelterConfig, "kind" | "building" | "layout">): SiteForm {
  if (c.layout) return layoutForm(c.layout.parts);
  if (c.kind === "hybride") return "hybrid";
  if (c.kind === "tentes") return "camp";
  if (c.kind !== "dur") return "unknown";
  if (c.building === "dedie") return "residence";
  if (c.building === "ecole" || c.building === "college" || c.building === "lycee") return "school";
  return "hall";
}

export function planShelter(c: ShelterConfig): SitePlan {
  const form = siteForm(c);
  // Un camp tient sa capacité de ses tentes, un plan composé de ses composants ; le serveur fait le même calcul.
  const tented = c.tents && c.perTent ? c.tents * c.perTent : null;
  const capacity =
    !c.layout && c.kind === "tentes" && tented !== null ? tented : !c.layout && c.kind === "hybride" && tented !== null ? tented + Math.max(0, c.hardCapacity ?? 0) : Math.max(0, c.capacity);
  const conf: ShelterConfig = { ...c, capacity, occupants: Math.max(0, c.occupants) };
  const sizing = siteSizing(conf);
  const rnd = seeded(`${c.id}|${form}`);
  const base = c.layout ? planLayout(c.layout, c.supplies) : form === "camp" ? planCamp(conf, sizing) : form === "hybrid" ? planHybrid(conf, sizing) : planBuilding(conf, sizing);
  const composed = "solids" in base;
  const { site } = base;

  const overflow = Math.max(0, conf.occupants - capacity);
  // Les hébergés des places qu'on ne dessine pas ne se reversent pas dans les autres.
  const drawnBeds = base.places.reduce((s, p) => s + p.beds, 0);
  const share = capacity > 0 ? Math.min(1, drawnBeds / capacity) : 0;
  fillPlaces(base.places, base.groups, Math.round(Math.min(conf.occupants, capacity) * share));
  // Sur un plan composé, les latrines posées existent toutes : aucune n'est « pour plus tard ».
  if (!composed) markToiletsNow(base.services, sizing.toilets.now);

  const gateX = composed ? base.gateX : base.roads[0].x;
  const court = { x: gateX, z: site.d / 2 - 4, w: Math.min(26, site.w - 8), d: 3.5 };
  const { figures, perFigure } = placeFigures(conf, base.places, base.walk, court, rnd);
  // Dans un plan composé, une allée peut passer sous autre chose : personne ne marche dans un mur.
  if (composed) {
    for (const f of figures) {
      if (f.inside || !(Math.abs(f.x) > site.w / 2 || Math.abs(f.z) > site.d / 2 || base.solids.some((s) => within(s, f, 0.3)))) continue;
      f.x = court.x + (rnd() - 0.5) * court.w;
      f.z = court.z + (rnd() - 0.5) * court.d;
    }
  }

  // Des arbres dans l'enceinte : ceux qu'on a posés, ou aux places prévues ; d'autres tout autour.
  const trees: SitePlan["trees"] = (composed ? base.trees : base.shade
    .filter((p) => Math.abs(p.x) < site.w / 2 - 1.5 && Math.abs(p.z) < site.d / 2 - 1.5)
    .filter((p) => !base.services.some((s) => Math.abs(s.x - p.x) < extent(s).w / 2 + 1.6 && Math.abs(s.z - p.z) < extent(s).d / 2 + 1.6))
    .filter((p) => !base.places.some((s) => Math.abs(s.x - p.x) < extent(s).w / 2 + 1.8 && Math.abs(s.z - p.z) < extent(s).d / 2 + 1.8))
    .filter((p) => !base.masts.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < 1.5))
  ).map((p) => ({ x: p.x, z: p.z, size: 0.85 + rnd() * 0.35, tall: false }));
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
    composed,
    building: form === "camp" || form === "unknown" ? null : (c.building ?? "autre"),
    name: c.nom,
    code: c.id,
    site,
    gateX,
    levels: "levels" in base ? base.levels : 1,
    tentModels: "tentModels" in base ? base.tentModels : "tent" in base ? [base.tent] : [],
    tents: "wanted" in base && base.wanted > 0 ? { count: base.wanted, recorded: composed || !!c.tents } : null,
    places: base.places,
    groups: base.groups,
    wings: "wings" in base ? base.wings : [],
    halls: "halls" in base ? base.halls : [],
    services: base.services,
    masts: base.masts,
    roads: base.roads,
    paved: "paved" in base ? base.paved : [],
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

/** Un point est-il dans un rectangle tourné, à `slack` mètre près ? */
function within(r: Rect, p: { x: number; z: number }, slack: number): boolean {
  const [c, s] = [Math.cos(r.rot ?? 0), Math.sin(r.rot ?? 0)];
  const [dx, dz] = [p.x - r.x, p.z - r.z];
  return Math.abs(dx * c - dz * s) < r.w / 2 + slack && Math.abs(dx * s + dz * c) < r.d / 2 + slack;
}

/** L'enveloppe de tout ce qui est bâti ou monté : ce que la caméra doit cadrer. */
export const planBounds = (plan: SitePlan) => boundsOf([...plan.places, ...plan.services, ...plan.wings, ...plan.halls]);
