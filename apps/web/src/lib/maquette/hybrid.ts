// ============================================================================
// IRIS — l'implantation type d'un abri hybride (ADR 0054)
//
// Un bâtiment et son camp, sur un même terrain : l'école garde sa cour, son
// portail et les services communs ; les tentes se rangent à côté d'elle, ou
// derrière quand le site serait trop allongé, avec leurs propres latrines.
// Une voie de desserte relie le portail au camp.
// ============================================================================

import { planBuilding, type BuildingPlan } from "./building";
import { planCamp } from "./camp";
import { siteSizing } from "./services";
import type { Rect, ShelterConfig, SiteSizing, TentModel } from "./types";

export interface HybridPlan extends BuildingPlan {
  tent: TentModel;
  wanted: number;
}

const ROAD = 3.6;
/** De l'axe d'une desserte à la clôture : elle passe entre les services et l'enceinte. */
const EDGE = 2.6;

export function planHybrid(c: ShelterConfig, sizing: SiteSizing): HybridPlan {
  const hard = Math.max(1, Math.min(c.hardCapacity ?? 0, c.capacity - 1));
  const under = Math.max(1, c.capacity - hard);
  // Le camp a ses latrines ; le bâtiment, le reste du compte : le total reste celui du repère.
  const campConf: ShelterConfig = { ...c, kind: "tentes", capacity: under, vehicles: 0 };
  const own = siteSizing(campConf).toilets.full;
  const toilets = (full: number): SiteSizing => ({ ...sizing, toilets: { ...sizing.toilets, full } });
  const b = planBuilding({ ...c, kind: "dur", capacity: hard }, toilets(Math.max(0, sizing.toilets.full - own)));
  const k = planCamp(campConf, toilets(own), true);

  // Côte à côte, ou le camp derrière : ce qui se rapproche le plus d'un terrain ordinaire.
  const beside = { w: b.site.w + k.site.w, d: Math.max(b.site.d, k.site.d) };
  const behind = { w: Math.max(b.site.w, k.site.w), d: b.site.d + k.site.d };
  const stretch = (s: { w: number; d: number }) => Math.abs(Math.log(s.w / s.d / 1.4));
  const row = stretch(beside) <= stretch(behind);
  const site = row ? beside : behind;
  const [west, south] = [-site.w / 2, site.d / 2];
  const at = { x: west + b.site.w / 2, z: south - b.site.d / 2 };
  const camp = row ? { x: site.w / 2 - k.site.w / 2, z: south - k.site.d / 2 } : { x: west + k.site.w / 2, z: -site.d / 2 + k.site.d / 2 };

  const move = (by: { x: number; z: number }) => <T extends { x: number; z: number }>(o: T): T => ({ ...o, x: o.x + by.x, z: o.z + by.z });
  const [mb, mk] = [move(at), move(camp)];
  const gate = b.roads[0].x + at.x;

  const across = (x0: number, x1: number, z: number): Rect => ({ x: (x0 + x1) / 2, z, w: Math.abs(x1 - x0) + ROAD, d: ROAD });
  const links: Rect[] = row
    ? [across(gate, camp.x, south - EDGE)]
    : [
        across(west + EDGE, gate, south - EDGE),
        { x: west + EDGE, z: (south - 0.8 + camp.z + k.site.d / 2 - 4.4) / 2, w: ROAD, d: south - 0.8 - (camp.z + k.site.d / 2 - 4.4) },
        across(west + EDGE, camp.x, camp.z + k.site.d / 2 - EDGE),
      ];
  const onRoad = (p: { x: number; z: number }) => links.some((r) => Math.abs(p.x - r.x) < r.w / 2 + 1 && Math.abs(p.z - r.z) < r.d / 2 + 1);

  return {
    site,
    levels: b.levels,
    tent: k.tent,
    wanted: k.wanted,
    places: [...b.places.map(mb), ...k.places.map((p) => ({ ...mk(p), group: p.group + b.groups.length, code: `T${p.group + 1}-${p.code.split("-")[1]}` }))],
    groups: [...b.groups.map(mb), ...k.groups.map((g, i) => ({ ...mk(g), code: `T${i + 1}` }))],
    wings: b.wings.map(mb),
    halls: b.halls.map(mb),
    services: [...b.services.map(mb), ...k.services.map(mk)],
    masts: [...b.masts.map(mb), ...k.masts.map(mk)].filter((p) => !onRoad(p)),
    roads: [...b.roads.map(mb), ...links, ...k.roads.map(mk)],
    paved: b.paved.map(mb),
    walk: [...b.walk.map(mb), ...k.walk.map(mk)],
    shade: [...b.shade.map(mb), ...k.shade.map(mk)].filter((p) => !onRoad(p)),
    pitch: b.pitch ? mb(b.pitch) : null,
  };
}
