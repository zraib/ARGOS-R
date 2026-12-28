import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { direction, frameSite, type SiteBox } from "../scene/framing";

// La maquette reste centrée sous tous les angles (ADR 0038) : un demi-tour ne
// doit ni la pousser hors du cadre ni laisser le haut de l'image vide.

const RAD = Math.PI / 180;
const FOV = 30 * RAD;
const sites: Record<string, SiteBox> = {
  camp: { x: 95, z: 80, height: 6, depth: 6 },
  "long camp": { x: 60, z: 140, height: 6, depth: 6 },
  école: { x: 55, z: 50, height: 9, depth: 5 },
};

/** Le site dans l'image, en fractions du demi-cadre : (0, 0) au centre, 1 au bord. */
function projected(site: SiteBox, azimuth: number, elevation: number, aspect: number) {
  const { aim, distance } = frameSite(site, azimuth, elevation, FOV, aspect);
  const dir = direction(azimuth, elevation);
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), dir).normalize();
  const up = new Vector3().crossVectors(dir, right);
  const tv = Math.tan(FOV / 2);
  const pts = Array.from({ length: 8 }, (_, i) => {
    const rel = new Vector3(i & 1 ? site.x : -site.x, i & 2 ? site.height : -site.depth, i & 4 ? site.z : -site.z).sub(aim);
    const away = distance - rel.dot(dir);
    return { x: rel.dot(right) / away / (tv * aspect), y: rel.dot(up) / away / tv };
  });
  const [xs, ys] = [pts.map((p) => p.x), pts.map((p) => p.y)];
  return { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.min(...ys), top: Math.max(...ys) };
}

describe("maquette : le cadrage", () => {
  for (const [name, site] of Object.entries(sites)) {
    it(`${name} : centré et entier, tout autour, en grand comme sur un téléphone`, () => {
      for (const aspect of [1.6, 1]) {
        for (const elevation of [8, 33, 60, 89]) {
          for (let azimuth = 0; azimuth < 360; azimuth += 15) {
            const p = projected(site, azimuth * RAD, elevation * RAD, aspect);
            const at = `${aspect} · ${elevation}° · ${azimuth}°`;
            expect(Math.abs(p.left + p.right) / 2, at).toBeLessThan(0.001);
            expect(Math.abs(p.top + p.bottom) / 2, at).toBeLessThan(0.001);
            expect(Math.max(p.right, p.top, -p.left, -p.bottom), at).toBeLessThan(1.001);
            // Il remplit le cadre dans un sens au moins.
            expect(Math.max(p.right, p.top, -p.left, -p.bottom), at).toBeGreaterThan(0.999);
          }
        }
      }
    });
  }
});
