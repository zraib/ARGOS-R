import { describe, expect, it } from "vitest";
import { faultDisplacement, okadaSurface } from "@/lib/tsunami/okada";

// La table de contrôle de l'article (Okada 1985, table 2) : un point, une
// faille, et le déplacement attendu au millième de millimètre près.
describe("la déformation du fond (Okada 1985)", () => {
  const dip70 = (70 * Math.PI) / 180;

  it("retrouve le cas 2 de la table de contrôle : décrochement", () => {
    const [ux, uy, uz] = okadaSurface(2, 3, 4, dip70, 3, 2, 1, 0);
    expect(ux).toBeCloseTo(-8.689e-3, 6);
    expect(uy).toBeCloseTo(-4.298e-3, 6);
    expect(uz).toBeCloseTo(-2.747e-3, 6);
  });

  it("retrouve le cas 2 de la table de contrôle : chevauchement", () => {
    const [ux, uy, uz] = okadaSurface(2, 3, 4, dip70, 3, 2, 0, 1);
    expect(ux).toBeCloseTo(-4.682e-3, 6);
    expect(uy).toBeCloseTo(-3.527e-2, 5);
    expect(uz).toBeCloseTo(-3.564e-2, 5);
  });

  it("soulève le fond au-dessus d'un chevauchement, et l'abaisse derrière", () => {
    // Faille de 100 × 50 km, pendage 30° vers l'est (azimut nord), 5 m de glissement.
    const f = { strikeDeg: 0, dipDeg: 30, rakeDeg: 90, length: 100e3, width: 50e3, slip: 5, depth: 17.5e3 };
    const above = faultDisplacement(f, -10e3, 0)[2];
    const behind = faultDisplacement(f, 60e3, 0)[2];
    expect(above).toBeGreaterThan(1);
    expect(behind).toBeLessThan(0);
    // Loin, plus rien ne bouge.
    expect(Math.abs(faultDisplacement(f, 0, 900e3)[2])).toBeLessThan(0.01);
  });

  it("reste fini sur le prolongement du plan", () => {
    const f = { strikeDeg: 42, dipDeg: 35, rakeDeg: 90, length: 165e3, width: 70e3, slip: 10.7, depth: 24e3 };
    for (let e = -300e3; e <= 300e3; e += 12.5e3) {
      for (let n = -300e3; n <= 300e3; n += 12.5e3) {
        const u = faultDisplacement(f, e, n);
        expect(Number.isFinite(u[0]) && Number.isFinite(u[1]) && Number.isFinite(u[2])).toBe(true);
        expect(Math.abs(u[2])).toBeLessThan(f.slip);
      }
    }
  });

  it("retourne la déformation quand le glissement s'inverse", () => {
    const thrust = { strikeDeg: 250, dipDeg: 40, rakeDeg: 90, length: 60e3, width: 25e3, slip: 3, depth: 12e3 };
    const normal = { ...thrust, rakeDeg: -90 };
    const a = faultDisplacement(thrust, 8e3, -5e3);
    const b = faultDisplacement(normal, 8e3, -5e3);
    expect(b[2]).toBeCloseTo(-a[2], 9);
  });
});
