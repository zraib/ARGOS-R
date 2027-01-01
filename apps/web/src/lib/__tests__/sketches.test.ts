import { describe, expect, it } from "vitest";
import { SKETCH_LIMITS, addSketchPoint, arrowHead, moveSketchPoint, newSketch, niceRadius, officialDraft, removeSketchPoint, shapeOfDraft, simplify, sketchAnchor, sketchBody, sketchDraftOf, sketchGeometry, sketchMeasure, sketchProblem, strokePoints, type SketchDraft, type SketchView } from "@/lib/sketches";

const habits = { color: "red", audience: "side", incidentId: "" } as const;
const draw = (d: SketchDraft, ...pts: [number, number][]) => pts.reduce((x, p) => addSketchPoint(x, p, 20_000), d);
const view = (o: Partial<SketchView>): SketchView => ({ id: "CRQ-1", kind: "zone", label: "", color: "red", points: [], audience: "side", side: "military", by: "FAR1", byName: "Cdt D. Rami", byRole: "far_planification", at: "2026-12-31T10:00:00Z", mine: true, may: ["edit", "erase"], ...o });

describe("Croquis : le dessin", () => {
  it("un repère, un texte et un cercle gardent un seul point, un trait les ajoute", () => {
    expect(draw(newSketch("point", habits), [-8, 31], [-7, 32]).pts).toEqual([[-7, 32]]);
    expect(draw(newSketch("line", habits), [-8, 31], [-7, 32]).pts).toHaveLength(2);
  });

  it("le premier rayon d'un cercle suit la vue, le centre déplacé garde le rayon choisi", () => {
    const first = draw(newSketch("circle", habits), [-8, 31]);
    expect(first.radiusM).toBe(2000);
    expect(addSketchPoint({ ...first, radiusM: 750 }, [-7.9, 31], 400_000).radiusM).toBe(750);
    expect([niceRadius(7), niceRadius(640), niceRadius(9_000_000)]).toEqual([20, 500, SKETCH_LIMITS.radiusMax]);
  });

  it("main levée : un trait, tiré d'un geste", () => {
    expect(newSketch("free", habits)).toMatchObject({ kind: "line", free: true, pts: [] });
  });

  it("dit ce qui manque : la forme, puis les mots d'un texte", () => {
    expect(sketchProblem(newSketch("text", habits))).toBe("shape");
    expect(sketchProblem(draw(newSketch("text", habits), [-8, 31]))).toBe("text");
    expect(sketchProblem({ ...draw(newSketch("text", habits), [-8, 31]), label: "DZ" })).toBeNull();
    expect(sketchProblem(draw(newSketch("zone", habits), [-8, 31], [-7, 31]))).toBe("shape");
    expect(sketchProblem(draw(newSketch("arrow", habits), [-8, 31], [-7, 31]))).toBeNull();
  });

  it("un point se déplace, se retire, et la limite tient", () => {
    const d = draw(newSketch("line", habits), [-8, 31], [-7, 32]);
    expect(moveSketchPoint(d, 0, [-9, 30]).pts[0]).toEqual([-9, 30]);
    expect(removeSketchPoint(d, 0).pts).toEqual([[-7, 32]]);
    const full = { ...d, pts: Array.from({ length: SKETCH_LIMITS.points }, (): [number, number] => [-8, 31]) };
    expect(addSketchPoint(full, [-7, 31], 1000)).toBe(full);
  });

  it("part à l'API sans blancs, au mètre près, et se reprend tel quel", () => {
    const d = { ...draw(newSketch("circle", habits), [-8.12345678, 31.1]), label: "  Poser ici ", radiusM: 300 };
    expect(sketchBody(d)).toEqual({ label: "Poser ici", note: "", color: "red", audience: "side", incidentId: "", points: [[-8.123457, 31.1]], radiusM: 300 });
    expect(sketchDraftOf(view({ kind: "circle", points: [[-8, 31]], radiusM: 300, incidentId: "INC-1" }))).toMatchObject({ editing: "CRQ-1", radiusM: 300, incidentId: "INC-1", pts: [[-8, 31]] });
  });
});

describe("Croquis : un geste", () => {
  const wave = Array.from({ length: 3000 }, (_, i) => ({ x: i, y: 200 * Math.sin(i / 9) }));
  it("un trait droit se dit en deux points, un détour garde son sommet", () => {
    expect(simplify([{ x: 0, y: 0 }, { x: 5, y: 0.4 }, { x: 10, y: 0 }], 1.5)).toHaveLength(2);
    expect(simplify([{ x: 0, y: 0 }, { x: 5, y: 9 }, { x: 10, y: 0 }], 1.5)).toHaveLength(3);
  });
  it("tient toujours dans la limite, et garde ses deux bouts", () => {
    const pts = strokePoints(wave);
    expect(pts.length).toBeLessThanOrEqual(SKETCH_LIMITS.points);
    expect([pts[0], pts.at(-1)]).toEqual([wave[0], wave.at(-1)]);
  });
  it("un simple toucher n'est pas un trait", () => {
    expect(strokePoints([{ x: 4, y: 4 }, { x: 6, y: 5 }])).toEqual([]);
  });
});

describe("Croquis : sur la carte", () => {
  it("une zone se ferme, un trait reste ouvert, un point n'a pas de forme", () => {
    const pts: [number, number][] = [[-8, 31], [-7, 31], [-7, 32]];
    expect(sketchGeometry({ kind: "zone", points: pts })).toEqual({ type: "Polygon", coordinates: [[...pts, pts[0]]] });
    expect(sketchGeometry({ kind: "line", points: pts })).toMatchObject({ type: "LineString" });
    expect(sketchGeometry({ kind: "point", points: [pts[0]] })).toBeNull();
    expect(sketchGeometry(shapeOfDraft(newSketch("circle", habits)))).toBeNull();
  });

  it("la pointe d'une flèche suit la fin du trait, pas son dernier frémissement", () => {
    expect(arrowHead({ kind: "arrow", points: [[-8, 31], [-8, 32]] })?.bearing).toBeCloseTo(0);
    expect(arrowHead({ kind: "arrow", points: [[-8, 31], [-7, 31]] })?.bearing).toBeCloseTo(90);
    expect(arrowHead({ kind: "arrow", points: [[-8, 31], [-7, 31], [-6.9999, 31.0001], [-7, 31.0002]] })!.bearing).toBeCloseTo(90, 0);
    expect(arrowHead({ kind: "line", points: [[-8, 31], [-7, 31]] })).toBeNull();
  });

  it("le nom se pose en haut d'une zone et au départ d'une flèche", () => {
    expect(sketchAnchor({ kind: "zone", points: [[-8, 31], [-7, 33], [-6, 31]] })).toEqual([-7, 33]);
    expect(sketchAnchor({ kind: "arrow", points: [[-8, 31], [-7, 33]] })).toEqual([-8, 31]);
  });

  it("une zone a une surface, un trait une longueur, un point rien", () => {
    expect(sketchMeasure({ kind: "circle", points: [[-8, 31]], radiusM: 1000 }).areaKm2).toBeCloseTo(Math.PI);
    expect(sketchMeasure({ kind: "line", points: [[-8, 31], [-8, 32]] }).km).toBeCloseTo(111.2, 0);
    expect(sketchMeasure({ kind: "point", points: [[-8, 31]] })).toEqual({});
  });
});

describe("Croquis : en faire un tracé de la conduite", () => {
  it("une zone un périmètre, un trait un itinéraire, un point un barrage, un texte rien", () => {
    const zone: [number, number][] = [[-8, 31], [-7, 31], [-7, 32]];
    expect(officialDraft(view({ label: "Zone nord", points: zone, incidentId: "INC-1" }))).toMatchObject({ kind: "perimeter", shape: "outline", pts: zone, name: "Zone nord", incidentId: "INC-1", sketch: "CRQ-1" });
    expect(officialDraft(view({ kind: "circle", points: [[-8, 31]], radiusM: 90_000 }))).toMatchObject({ kind: "perimeter", shape: "circle", radiusM: 50_000 });
    expect(officialDraft(view({ kind: "arrow", points: Array.from({ length: 60 }, (_, i): [number, number] => [-8 + i / 100, 31]) }))?.pts).toHaveLength(25);
    expect(officialDraft(view({ kind: "point", points: [[-8, 31]] }))?.kind).toBe("roadblock");
    expect(officialDraft(view({ kind: "text", points: [[-8, 31]] }))).toBeNull();
  });
});
