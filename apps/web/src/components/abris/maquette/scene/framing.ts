// ============================================================================
// IRIS — cadrer une maquette d'abri, sous tous les angles
//
// La perspective grossit ce qui est proche : viser le milieu du site ne le
// centre pas dans l'image, il faut viser un peu devant. Ce point change avec
// l'angle de vue. On le recalcule donc à chaque angle ; si l'on tournait
// autour du point trouvé pour un seul angle, le site sortirait du cadre au
// bout d'un demi-tour.
// ============================================================================

import { Vector3 } from "three";

/** Le volume à cadrer, centré sur l'origine : demi-côtés, hauteur au-dessus du sol, épaisseur du socle. */
export interface SiteBox {
  x: number;
  z: number;
  height: number;
  depth: number;
}

export interface Framing {
  /** Le point visé, dans le plan qui passe par le milieu du site, face au regard. */
  aim: Vector3;
  /** La distance de ce point où le site touche les bords du cadre. */
  distance: number;
}

const UP = new Vector3(0, 1, 0);

/** Du site vers l'œil : azimut depuis le sud, vers l'est ; élévation au-dessus du sol (radians). */
export const direction = (azimuth: number, elevation: number) =>
  new Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));

/** Un coin du site dans le repère de l'œil : écart latéral ou vertical (`off`), avancée vers l'œil (`near`). */
interface Edge {
  off: number;
  near: number;
}

/** Les deux bords du site pour une demi-ouverture `t` (tangente) : le recul qu'il faut et le centre à viser. */
const edges = (pts: Edge[], t: number) => {
  const hi = Math.max(...pts.map((p) => p.off + t * p.near));
  const lo = Math.max(...pts.map((p) => -p.off + t * p.near));
  return { back: (hi + lo) / (2 * t), center: (hi - lo) / 2 };
};

/** Vu de la distance `back`, le centre qui laisse autant de vide d'un bord que de l'autre. */
const centerAt = (pts: Edge[], widest: number, back: number): number => {
  // Le site occupe une ouverture `t` plus petite que le cadre ; plus `t` est petit, plus il faudrait reculer.
  let [out, inside] = [0, widest];
  for (let i = 0; i < 24; i++) {
    const t = (out + inside) / 2;
    if (edges(pts, t).back > back) out = t;
    else inside = t;
  }
  return edges(pts, inside).center;
};

/** Où viser et d'où, pour que le site remplisse le cadre et y soit centré. `fov` : ouverture verticale, en radians. */
export function frameSite(site: SiteBox, azimuth: number, elevation: number, fov: number, aspect: number): Framing {
  const dir = direction(azimuth, elevation);
  const right = new Vector3().crossVectors(UP, dir).normalize();
  if (right.lengthSq() < 0.5) right.set(1, 0, 0);
  const up = new Vector3().crossVectors(dir, right).normalize();
  const corners = Array.from({ length: 8 }, (_, i) => new Vector3(i & 1 ? site.x : -site.x, i & 2 ? site.height : -site.depth, i & 4 ? site.z : -site.z));
  const across = corners.map((c) => ({ off: c.dot(right), near: c.dot(dir) }));
  const along = corners.map((c) => ({ off: c.dot(up), near: c.dot(dir) }));
  const tv = Math.tan(fov / 2);
  const th = tv * aspect;
  const distance = Math.max(edges(across, th).back, edges(along, tv).back);
  const aim = new Vector3().addScaledVector(right, centerAt(across, th, distance)).addScaledVector(up, centerAt(along, tv, distance));
  return { aim, distance };
}
