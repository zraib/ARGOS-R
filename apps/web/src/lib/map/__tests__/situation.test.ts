import { describe, expect, it } from "vitest";
import type { Incident } from "@/lib/types";
import { ALERT_LEVEL_COLOR } from "@/lib/map/palette";
import { MOROCCO_POLY, pointInMorocco } from "@/lib/map/morocco";
import { DOT_RADIUS, OUTLINE_WIDTH, SITUATION_ANCHOR, moroccoOutline, outlineStyle, situationCounts, situationDots, type AlertLevel } from "@/lib/map/situation";

// ============================================================================
// Le pays vu de loin : contour au niveau d'alerte, points des incidents
// actifs, comptes de l'étiquette de situation. La couleur ne porte jamais
// seule l'information : l'épaisseur et la taille la doublent.
// ============================================================================

function incident(id: string, sev: Incident["sev"], st: Incident["st"] = "open", extra: Partial<Incident> = {}): Incident {
  return { id, sev, st, ll: [-7.6, 33.5], titre: id, ...extra } as Incident;
}

describe("contour national", () => {
  it("anneau fermé, Provinces du Sud comprises", () => {
    const f = moroccoOutline();
    const c = f.geometry.coordinates;
    expect(c[0]).toEqual(c[c.length - 1]);
    expect(c.length).toBe(MOROCCO_POLY.length + (MOROCCO_POLY[0][0] === MOROCCO_POLY[MOROCCO_POLY.length - 1][0] ? 0 : 1));
    expect(Math.min(...c.map((p) => p[1]))).toBeLessThan(22); // Lagouira
  });

  it("couleur de la barre du haut ET épaisseur croissante avec le niveau", () => {
    const niveaux: AlertLevel[] = [1, 2, 3, 4];
    for (const n of niveaux) expect(outlineStyle(n).color).toBe(ALERT_LEVEL_COLOR[n]);
    for (let i = 1; i < niveaux.length; i++) expect(OUTLINE_WIDTH[niveaux[i]]).toBeGreaterThan(OUTLINE_WIDTH[niveaux[i - 1]]);
  });

  it("l'étiquette s'attache à la pointe nord, en territoire national", () => {
    expect(pointInMorocco(SITUATION_ANCHOR[0], SITUATION_ANCHOR[1])).toBe(true);
    expect(SITUATION_ANCHOR[1]).toBeGreaterThan(35.5);
  });
});

describe("incidents vus de loin", () => {
  const liste = [
    incident("a", "high"),
    incident("b", "low"),
    incident("c", "medium"),
    incident("d", "high", "closed"),
    incident("e", "high", "prog", { archived: true }),
    incident("f", "high", "prog"),
  ];

  it("comptes : actifs (ni clos ni archivés) et critiques (gravité haute)", () => {
    expect(situationCounts(liste)).toEqual({ active: 4, critical: 2 });
    expect(situationCounts([])).toEqual({ active: 0, critical: 0 });
  });

  it("un point par incident actif ; les critiques dessinés en dernier, plus gros", () => {
    const fc = situationDots(liste);
    expect(fc.features.map((f) => f.properties?.id)).toEqual(["b", "c", "a", "f"]);
    const r = fc.features.map((f) => f.properties?.r as number);
    expect(r).toEqual([DOT_RADIUS.low, DOT_RADIUS.medium, DOT_RADIUS.high, DOT_RADIUS.high]);
    expect(DOT_RADIUS.high).toBeGreaterThan(DOT_RADIUS.medium);
    expect(DOT_RADIUS.medium).toBeGreaterThan(DOT_RADIUS.low);
  });

  it("sans position valable, pas de point", () => {
    const sans = incident("x", "high", "open", { ll: [Number.NaN, 30] as [number, number] });
    expect(situationDots([sans]).features).toEqual([]);
    expect(situationCounts([sans]).active).toBe(1);
  });
});
