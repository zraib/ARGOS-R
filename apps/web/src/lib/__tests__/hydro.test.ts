import { describe, expect, it } from "vitest";
import { cellSizeMeters, gridCorners, gridPixel, lngLatToTileFrac, pixelLngLat, tileFracToLngLat, type DemGrid } from "@/lib/flood/grid";
import { HAZARD_CLASSES, HAZARD_LIMITS, HAZARD_RGB, UNSAFE_FROM, hazardClass } from "@/lib/flood/hazard";
import { FLOODED_DEPTH, FloodSimulation, SEA_MIN_KM2, froehlichPeak, hydrographVolume, isSea, plateauHydrograph, scenarioOf, seaMask, triangularHydrograph } from "@/lib/flood/hydro";
import { PASSED, floodPalette, frameBox, snapshotFrame, unionBox } from "@/lib/flood/frames";
import { FINEST_Z, MAX_CELL_STEPS, MAX_TILES, SCOUT_Z, finalRect, scoutRect, type ScoutReading } from "@/lib/flood/plan";
import { scoutFlood, startFlood } from "@/lib/flood/remote";
import { BUILDINGS_FROM, FLOOD_DEFAULTS, SETUP_KEYS, boundsOf, buildingsKm2, hypothesisKey, paramsOf, playedFor, resultOf, setupOf, tidy } from "@/lib/flood/result";
import { FloodRun, driveFloodRun, type FloodSetup, type FloodSummary, type FloodView } from "@/lib/flood/run";
import { FloodTeller, scoutedOf } from "@/lib/flood/wire";
import { canvasWidth, paintSpread } from "@/lib/sim/spread";

/** Une grille de synthèse `w × h` dont l'altitude est donnée par `f(x, y)`. */
function grille(w: number, h: number, f: (x: number, y: number) => number): DemGrid {
  const elev = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) elev[y * w + x] = f(x, y);
  return { z: 12, x0: 2000, y0: 1650, tx: 1, ty: 1, width: w, height: h, elev };
}

/** Un déversement de `q` m³/s pendant `s` secondes, joué `horizon` secondes. */
const verse = (q: number, s: number, horizon = s): FloodSetup => ({ source: "lake", peakQ: 0, durationH: s / 3600, volumeHm3: (q * s) / 1e6, damHeightM: 0, horizonH: horizon / 3600 });

describe("géométrie de la grille d'altitude", () => {
  it("la géométrie Web Mercator fait l'aller-retour", () => {
    const [lng, lat] = [-7.6, 33.58];
    const { x, y } = lngLatToTileFrac(lng, lat, 12);
    const back = tileFracToLngLat(x, y, 12);
    expect(back[0]).toBeCloseTo(lng, 6);
    expect(back[1]).toBeCloseTo(lat, 6);
    // ~32 m par cellule à z12 sous cette latitude ; ~19 m à z13 à l'équateur.
    expect(cellSizeMeters(12, 33.58)).toBeCloseTo(31.8, 0);
    expect(cellSizeMeters(13, 0)).toBeCloseTo(19.1, 0);
  });

  it("une cellule se retrouve par son point, et son centre retombe dedans", () => {
    const g = grille(4, 4, () => 100);
    const centre = pixelLngLat(g, 2, 1);
    expect(gridPixel(g, centre[0], centre[1])).toEqual({ px: 2, py: 1 });
    const [no, ne, se, so] = gridCorners(g);
    expect(no[0]).toBeLessThan(ne[0]);
    expect(no[1]).toBeGreaterThan(so[1]);
    expect(se[0]).toBeCloseTo(ne[0], 9);
    expect(gridPixel(g, 50, 50)).toBeNull();
  });
});

describe("hydrogrammes et scénarios", () => {
  it("le triangle vaut la moitié du rectangle, le plateau tout ; Froehlich donne une pointe plausible", () => {
    expect(hydrographVolume(triangularHydrograph(1000, 3600), 3600, 1)).toBeCloseTo(1.8e6, -3);
    expect(hydrographVolume(plateauHydrograph(250, 7200), 7200)).toBeCloseTo(1.8e6, 3);
    // 100 hm³ derrière 40 m d'eau : ~13 500 m³/s à la brèche.
    expect(froehlichPeak(1e8, 40)).toBeGreaterThan(13_000);
    expect(froehlichPeak(1e8, 40)).toBeLessThan(14_000);
  });

  it("chaque source donne son hydrogramme et ses chiffres dérivés", () => {
    const riviere = scenarioOf({ source: "river", peakQ: 2000, durationH: 6, volumeHm3: 0, damHeightM: 0, horizonH: 6 });
    expect(riviere.volumeM3).toBe((2000 * 6 * 3600) / 2);
    expect(riviere.hydrograph(2 * 3600)).toBeCloseTo(2000, 6); // le pic, au tiers
    const lac = scenarioOf({ source: "lake", peakQ: 0, durationH: 10, volumeHm3: 36, damHeightM: 0, horizonH: 12 });
    expect(lac.peakQ).toBeCloseTo(1000, 6);
    expect(lac.hydrograph(3600)).toBeCloseTo(1000, 6);
    const barrage = scenarioOf({ source: "dam", peakQ: 0, durationH: 0, volumeHm3: 100, damHeightM: 40, horizonH: 6 });
    expect(barrage.durationS).toBeCloseTo((2 * 1e8) / barrage.peakQ, 6);
    expect(hydrographVolume(barrage.hydrograph, barrage.durationS, 10)).toBeCloseTo(1e8, -5);
  });
});

describe("le danger d'une eau qui coule", () => {
  it("suit la grille publiée : hauteur, vitesse et leur produit", () => {
    // Australian Disaster Resilience Guideline 7-3 (AIDR 2017), d'après Smith, Davey et Cox (2014).
    expect(HAZARD_LIMITS).toEqual([
      { d: 0.3, v: 2, dv: 0.3 },
      { d: 0.5, v: 2, dv: 0.6 },
      { d: 1.2, v: 2, dv: 0.6 },
      { d: 2, v: 2, dv: 1 },
      { d: 4, v: 4, dv: 4 },
    ]);
    expect(hazardClass(0.2, 0.5)).toBe(1);
    expect(hazardClass(0.3, 1)).toBe(1);
    // Trente centimètres qui courent emportent une petite voiture.
    expect(hazardClass(0.3, 1.5)).toBe(2);
    expect(hazardClass(0.45, 0)).toBe(2);
    expect(hazardClass(1, 0.5)).toBe(3);
    // Un mètre d'eau qui coule à un mètre par seconde : un adulte ne tient plus.
    expect(hazardClass(1, 1)).toBe(4);
    expect(hazardClass(1.8, 0.2)).toBe(4);
    expect(hazardClass(0.2, 2.5)).toBe(5);
    expect(hazardClass(3, 1)).toBe(5);
    expect(hazardClass(4.5, 0)).toBe(6);
    expect(hazardClass(2, 3)).toBe(6);
    expect(hazardClass(0.5, 5)).toBe(6);
  });

  it("ne baisse jamais quand l'eau monte ou accélère, et a une teinte de plus en plus sombre par classe", () => {
    for (const d of [0.1, 0.3, 0.5, 1, 2, 4]) {
      for (const v of [0, 0.5, 1, 2, 3]) {
        expect(hazardClass(d + 0.2, v)).toBeGreaterThanOrEqual(hazardClass(d, v));
        expect(hazardClass(d, v + 0.5)).toBeGreaterThanOrEqual(hazardClass(d, v));
      }
    }
    const luma = HAZARD_RGB.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
    expect(HAZARD_RGB).toHaveLength(HAZARD_CLASSES.length);
    for (let k = 1; k < luma.length; k++) expect(luma[k]).toBeLessThan(luma[k - 1]);
    expect(UNSAFE_FROM).toBe(3);
  });
});

describe("onde inertielle sur le relief", () => {
  it("conserve le volume : ce qui entre est au sol tant que rien ne sort par les bords", () => {
    const g = grille(61, 61, () => 100);
    const sim = new FloodSimulation(g, 30, 30, 30, plateauHydrograph(200, 600));
    sim.advance(300);
    expect(sim.volumeOut).toBe(0);
    expect(sim.volumeIn).toBeGreaterThan(50_000);
    expect(Math.abs(sim.volumeIn - sim.volumeOnGround()) / sim.volumeIn).toBeLessThan(1e-3);
    expect(sim.activeCells).toBeLessThan(61 * 61);
    expect(sim.cellSteps).toBeGreaterThan(sim.steps);
  });

  it("descend la pente : le front avance vers l'aval, l'amont reste sec, la lame reste modeste", () => {
    // Un couloir à 1 % de pente vers l'est (cellules de 30 m) entre deux
    // versants (les bords de la grille sont ouverts : sans versants, l'eau
    // s'y perdrait), apport en x = 20.
    const g = grille(200, 7, (x, y) => (y === 0 || y === 6 ? 250 : 200 - 0.3 * x));
    const sim = new FloodSimulation(g, 30, 20, 3, plateauHydrograph(100, 3600));
    sim.advance(1800);
    expect(sim.h[3 * 200 + 60]).toBeGreaterThan(0.05);
    expect(sim.h[3 * 200 + 10]).toBeLessThan(0.01);
    expect(sim.hmax).toBeLessThan(5);
    expect(sim.volumeIn).toBeCloseTo(sim.volumeOnGround() + sim.volumeOut, -2);
  });

  it("ne franchit ni une crête plus haute que l'eau ni une tuile absente", () => {
    const crete = grille(100, 7, (x, y) => (y === 0 || y === 6 || x === 50 ? 250 : 200 - 0.3 * x));
    const s1 = new FloodSimulation(crete, 30, 20, 3, plateauHydrograph(100, 3600));
    s1.advance(1800);
    expect(s1.h[3 * 100 + 49]).toBeGreaterThan(0.05);
    expect(s1.h[3 * 100 + 70]).toBe(0);
    const trou = grille(20, 7, (x, y) => (y === 0 || y === 6 ? 150 : x === 10 ? NaN : 100));
    const s2 = new FloodSimulation(trou, 30, 5, 3, plateauHydrograph(50, 600));
    s2.advance(600);
    expect(s2.h[3 * 20 + 12]).toBe(0);
  });

  it("remplit une cuvette et s'y calme : la surface finit plate", () => {
    const g = grille(61, 61, (x, y) => 100 + 0.02 * ((x - 30) ** 2 + (y - 30) ** 2));
    const sim = new FloodSimulation(g, 30, 30, 30, plateauHydrograph(100, 600));
    sim.advance(4000);
    let haut = -Infinity;
    let bas = Infinity;
    for (let i = 0; i < sim.h.length; i++) {
      if (sim.h[i] <= 0.05) continue;
      const eta = g.elev[i] + sim.h[i];
      if (eta > haut) haut = eta;
      if (eta < bas) bas = eta;
    }
    expect(haut - bas).toBeLessThan(0.3);
    expect(sim.volumeOnGround()).toBeCloseTo(60_000, -3);
  });

  it("la mer boit ce qui l'atteint : rien ne s'y accumule, et le volume se retrouve", () => {
    // Un couloir entre deux murs, qui descend vers la mer : une nappe à l'altitude −5 sur toute la hauteur à partir de x = 60.
    const g = grille(100, 31, (x, y) => (x >= 60 ? -5 : y < 13 || y > 17 ? 80 : 12 - 0.2 * x));
    const sim = new FloodSimulation(g, 30, 10, 15, plateauHydrograph(150, 1800));
    sim.advance(3600);
    expect(sim.volumeSea).toBeGreaterThan(0.5 * sim.volumeIn);
    expect(sim.volumeEdge).toBe(0);
    for (let x = 60; x < 99; x++) {
      expect(sim.h[15 * 100 + x]).toBe(0);
      expect(sim.hazard[15 * 100 + x]).toBe(0);
    }
    expect(Math.abs(sim.volumeIn - sim.volumeOnGround() - sim.volumeSea) / sim.volumeIn).toBeLessThan(1e-3);
  });

  it("une cuvette à l'altitude zéro dans une plaine basse n'est pas la mer : l'eau s'y accumule", () => {
    // Une plaine à 3 m, fermée par un bourrelet, avec une cuvette de neuf cellules à −2 m : moins d'un hectare.
    const creux = (x: number, y: number) => x >= 30 && x <= 32 && y >= 9 && y <= 11;
    const g = grille(60, 21, (x, y) => (x < 2 || y < 2 || x > 57 || y > 18 ? 20 : creux(x, y) ? -2 : 3));
    const mer = seaMask(g.elev, 60, 21, 30);
    expect(mer.every((v) => v === 0)).toBe(true);
    expect(isSea(g, 30, 31, 10)).toBe(false);
    const sim = new FloodSimulation(g, 30, 20, 10, plateauHydrograph(50, 1800));
    sim.advance(3600);
    expect(sim.volumeSea).toBe(0);
    expect(sim.h[10 * 60 + 31]).toBeGreaterThan(2);
    expect(sim.hazard[10 * 60 + 31]).toBeGreaterThan(0);
    expect(Math.abs(sim.volumeIn - sim.volumeOnGround()) / sim.volumeIn).toBeLessThan(1e-3);
    // La même altitude sur une nappe d'un seul tenant de plus d'un kilomètre carré : c'est la mer, et seulement elle.
    const large = grille(100, 31, (x, y) => (x >= 60 ? 0 : creux(x, y) ? -2 : 3));
    const m2 = seaMask(large.elev, 100, 31, 30);
    expect(m2[15 * 100 + 80]).toBe(1);
    expect(m2[10 * 100 + 31]).toBe(0);
    expect(m2[15 * 100 + 20]).toBe(0);
    expect(m2.reduce((a, v) => a + v, 0)).toBe(40 * 31);
    expect(SEA_MIN_KM2).toBe(1);
    // À une maille plus large la même nappe reste la mer ; plus fine et trop petite, elle ne l'est plus.
    expect(seaMask(large.elev, 100, 31, 130)[15 * 100 + 80]).toBe(1);
    expect(seaMask(large.elev, 100, 31, 10)[15 * 100 + 80]).toBe(0);
  });

  it("garde pour chaque cellule sa plus haute lame, son plus fort danger et l'heure où l'eau est arrivée", () => {
    const g = grille(200, 7, (x, y) => (y === 0 || y === 6 ? 250 : 200 - 0.3 * x));
    const sim = new FloodSimulation(g, 30, 20, 3, plateauHydrograph(150, 900));
    sim.advance(3600);
    const at = (x: number) => 3 * 200 + x;
    // L'eau est passée puis s'est retirée : la plus haute lame dépasse celle qui reste.
    expect(sim.peak[at(40)]).toBeGreaterThan(sim.h[at(40)]);
    expect(sim.peak[at(40)]).toBeGreaterThanOrEqual(FLOODED_DEPTH);
    expect(sim.hazard[at(40)]).toBeGreaterThanOrEqual(1);
    // L'aval est atteint plus tard que l'amont ; ce que l'eau n'a pas touché n'a ni heure ni classe.
    expect(sim.arrival[at(40)]).toBeGreaterThan(0);
    expect(sim.arrival[at(80)]).toBeGreaterThan(sim.arrival[at(40)]);
    expect(sim.hazard[at(5)]).toBe(0);
    expect(Number.isNaN(sim.arrival[at(5)])).toBe(true);
    // La boîte de ce qui a été inondé contient ces cellules.
    expect(sim.ever).not.toBeNull();
    expect(sim.ever!.x0).toBeLessThanOrEqual(40);
    expect(sim.ever!.x1).toBeGreaterThan(80);
    // Une classe ne dépasse jamais celle de la plus haute lame à la vitesse de l'onde.
    for (let x = 21; x < 150; x++) {
      const i = at(x);
      if (sim.hazard[i] === 0) continue;
      expect(sim.hazard[i]).toBeLessThanOrEqual(hazardClass(sim.peak[i], Math.sqrt(9.81 * sim.peak[i])));
    }
  });
});

describe("images et course d'une simulation", () => {
  it("un instantané dit la classe atteinte et si l'eau y est encore ; la teinte est pleine sous l'eau, transparente après", () => {
    const g = grille(120, 7, (x, y) => (y === 0 || y === 6 ? 250 : 200 - 0.3 * x));
    const sim = new FloodSimulation(g, 30, 20, 3, plateauHydrograph(150, 900));
    sim.advance(3600);
    const f = snapshotFrame(sim, 3600);
    const at = (x: number) => f.data[(3 - f.y0) * f.w + (x - f.x0)];
    // Près du départ l'eau s'est retirée, plus bas elle est encore là.
    const passed = Array.from({ length: 90 }, (_, k) => 21 + k).filter((x) => (at(x) & PASSED) !== 0);
    const wet = Array.from({ length: 90 }, (_, k) => 21 + k).filter((x) => at(x) !== 0 && (at(x) & PASSED) === 0);
    expect(passed.length).toBeGreaterThan(0);
    expect(wet.length).toBeGreaterThan(0);
    for (const x of [...passed, ...wet]) expect(at(x) & 7).toBe(sim.hazard[3 * 120 + x]);
    expect(f.everKm2).toBeGreaterThan(f.area);
    expect(f.unsafeKm2).toBeLessThanOrEqual(f.everKm2);
    expect(Math.abs(f.volumeIn - 150 * 900) / (150 * 900)).toBeLessThan(0.005);
    // La plus haute lame est celle de toute la crue jusque-là, pas celle de l'instant : elle ne redescend pas.
    expect(f.maxDepth).toBeCloseTo(Math.max(...sim.peak), 6);
    expect(f.maxDepth).toBeGreaterThan(Math.max(...sim.h));
    const out = new Uint8ClampedArray(4 * 2);
    floodPalette(3, out, 0);
    floodPalette(3 | PASSED, out, 4);
    expect([out[0], out[1], out[2]]).toEqual([...HAZARD_RGB[2]]);
    expect([out[4], out[5], out[6]]).toEqual([...HAZARD_RGB[2]]);
    expect(out[3]).toBeGreaterThan(out[7]);
    // La peinture pose la teinte sur la boîte, et l'efface quand il n'y a plus d'image.
    const zone = unionBox(frameBox(f), null)!;
    const canvas = new Uint8ClampedArray(120 * 7 * 4);
    paintSpread(canvas, 120, zone, f, null, 0, floodPalette, false);
    expect(canvas[(3 * 120 + wet[0]) * 4 + 3]).toBe(215);
    paintSpread(canvas, 120, zone, null, null, 0, floodPalette, false);
    expect(canvas[(3 * 120 + wet[0]) * 4 + 3]).toBe(0);
  });

  it("le canevas d'un relief carré dont le côté est une puissance de deux prend une colonne de plus", () => {
    // Sans elle la carte demande des mipmaps que le canevas n'a pas, et dessine un rectangle noir.
    expect(canvasWidth(1024, 1024)).toBe(1025);
    expect(canvasWidth(256, 256)).toBe(257);
    expect(canvasWidth(768, 768)).toBe(768);
    expect(canvasWidth(1280, 1280)).toBe(1280);
    expect(canvasWidth(1024, 512)).toBe(1024);
    expect(canvasWidth(0, 0)).toBe(0);
  });

  it("la course dépose ses images à l'heure, note qui est atteint et quand, pose son bilan, et s'arrête sur demande", async () => {
    const g = grille(120, 7, (x, y) => (y === 0 || y === 6 ? 250 : 200 - 0.3 * x));
    const pois = [
      { id: "aval", kind: "hospital" as const, nom: "Aval", ll: pixelLngLat(g, 60, 3) },
      { id: "amont", kind: "city" as const, nom: "Amont", ll: pixelLngLat(g, 5, 3) },
    ];
    const init = { grid: g, cellMeters: 30, origin: pixelLngLat(g, 20, 3), seedPx: 20, seedPy: 3, setup: verse(100, 1200), frameEveryS: 100, pois };
    const run = new FloodRun(init);
    let appels = 0;
    await driveFloodRun(run, () => appels++);
    expect(run.done).toBe(true);
    expect(run.frames).toHaveLength(13);
    expect(run.frames.map((f) => f.t)).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200]);
    expect(run.frames[12].everKm2).toBeGreaterThan(run.frames[3].everKm2);
    expect(run.impacts.map((i) => i.id)).toEqual(["aval"]);
    expect(run.impacts[0].reachedAt).toBeGreaterThan(0);
    expect(run.impacts[0].reachedAt).toBeLessThanOrEqual(1200);
    expect(appels).toBeGreaterThan(0);
    // Le bilan : la surface par classe fait la surface inondée, le lieu atteint porte son heure et sa plus haute lame.
    const s = run.summary!;
    expect(s.byClass).toHaveLength(6);
    expect(s.byClass.reduce((a, b) => a + b, 0)).toBeCloseTo(s.floodedKm2, 9);
    expect(s.floodedKm2).toBeCloseTo(run.frames[12].everKm2, 9);
    expect(s.unsafeKm2).toBeCloseTo(s.byClass.slice(2).reduce((a, b) => a + b, 0), 9);
    expect(s.peakQ).toBeCloseTo(100, 6);
    expect(Math.abs(s.volumeIn - 120_000) / 120_000).toBeLessThan(0.005);
    expect(s.maxDepth).toBeGreaterThan(0.1);
    expect(s.truncated).toBe(false);
    expect(s.reached.map((r) => r.id)).toEqual(["aval"]);
    expect(s.reached[0].minutes).toBeCloseTo(run.impacts[0].reachedAt / 60, 6);
    expect(s.reached[0].depth).toBeGreaterThanOrEqual(run.impacts[0].value);
    expect(s.reached[0].cls).toBeGreaterThanOrEqual(1);
    // Le contour : fermé, autour du départ, dans l'emprise de la grille.
    expect(s.ring).not.toBeNull();
    expect(s.ring![0]).toEqual(s.ring![s.ring!.length - 1]);
    expect(s.ring!.length).toBeLessThanOrEqual(161);
    // Arrêt demandé avant de courir : rien ne se calcule, et cela se dit.
    const stop = new FloodRun({ ...init, pois: [] });
    stop.abort();
    await driveFloodRun(stop, () => {});
    expect(stop.aborted).toBe(true);
    expect(stop.done).toBe(false);
    expect(stop.summary).toBeNull();
    expect(stop.frames).toHaveLength(1);
  });

  it("dit qu'un résultat est tronqué quand l'eau sort par les bords du relief", async () => {
    // Un couloir ouvert à l'est : l'eau en sort.
    const g = grille(60, 7, (x, y) => (y === 0 || y === 6 ? 250 : 200 - 0.3 * x));
    const run = new FloodRun({ grid: g, cellMeters: 30, origin: pixelLngLat(g, 20, 3), seedPx: 20, seedPy: 3, setup: verse(150, 1800, 3600), frameEveryS: 600, pois: [] });
    await driveFloodRun(run, () => {});
    expect(run.summary!.volumeEdge).toBeGreaterThan(0.02 * run.summary!.volumeIn);
    expect(run.summary!.truncated).toBe(true);
    expect(scoutedOf(run).truncated).toBe(true);
  });
});

describe("le fil de calcul et son miroir", () => {
  const g = grille(120, 7, (x, y) => (y === 0 || y === 6 ? 250 : 200 - 0.3 * x));
  const init = { grid: g, cellMeters: 30, origin: pixelLngLat(g, 20, 3), seedPx: 20, seedPy: 3, setup: verse(100, 1200), frameEveryS: 100, pois: [{ id: "aval", kind: "hospital" as const, nom: "Aval", ll: pixelLngLat(g, 60, 3) }] };

  it("le calcul ne redit pas ce qu'il a déjà dit, ni l'image vide de l'instant zéro", async () => {
    const run = new FloodRun(init);
    const teller = new FloodTeller(run);
    expect(teller.next().frames).toHaveLength(0);
    const said: number[] = [];
    await driveFloodRun(run, () => {
      const u = teller.next();
      for (const f of u.frames) said.push(f.t);
    });
    expect(said).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200]);
    const last = teller.next();
    expect(last.frames).toHaveLength(0);
    expect(last.done).toBe(true);
    expect(last.summary).toBe(run.summary);
  });

  it("sans fil, le calcul tourne sur place et le miroir reçoit la même chose", async () => {
    const direct = new FloodRun(init);
    await driveFloodRun(direct, () => {});
    const view = await new Promise<FloodView>((ok) => {
      const v = startFlood(init, (x) => {
        if (x.done) ok(x);
      });
      // La vue est rendue tout de suite : l'instant zéro, et l'hypothèse jouée.
      expect(v.frames).toHaveLength(1);
      expect(v.setup).toEqual(init.setup);
      expect(v.origin).toEqual(init.origin);
      expect(v.done).toBe(false);
    });
    expect(view.frames).toHaveLength(13);
    expect(view.frames[12].everKm2).toBeCloseTo(direct.frames[12].everKm2, 9);
    expect(view.summary).toEqual(direct.summary);
    expect(view.impacts.map((i) => i.id)).toEqual(["aval"]);
  });

  it("un calcul arrêté ne dit plus rien", async () => {
    let calls = 0;
    const v = startFlood(init, () => calls++);
    v.abort();
    await new Promise((ok) => setTimeout(ok, 30));
    expect(v.aborted).toBe(true);
    expect(v.done).toBe(false);
    expect(v.frames).toHaveLength(1);
    expect(calls).toBeLessThanOrEqual(1);
  });

  it("le repérage rend l'étendue inondée et ce que le calcul a coûté", async () => {
    const s = await scoutFlood({ ...init, frameEveryS: 1200, pois: [] });
    expect(s.box).not.toBeNull();
    expect(s.box!.x1).toBeGreaterThan(60);
    expect(s.cellSteps).toBeGreaterThan(0);
    expect(s.truncated).toBe(false);
  });
});

describe("sur quel relief jouer", () => {
  const rect = scoutRect({ x: 489.3, y: 417.8 });
  const base: ScoutReading = { rect, box: null, seed: { px: 2 * 256 + 76, py: 2 * 256 + 204 }, cellSteps: 1e5, truncated: false };

  it("le repérage charge cinq tuiles de côté autour de celle du point de départ", () => {
    expect(rect).toEqual({ z: SCOUT_Z, x0: 487, y0: 415, tx: 5, ty: 5 });
  });

  it("une petite crue se joue à la maille la plus fine, sur le relief qui la contient", () => {
    const r = finalRect({ ...base, box: { x0: 580, y0: 700, x1: 620, y1: 760 } });
    expect(r.z).toBe(FINEST_Z);
    expect(r.tx * r.ty).toBeLessThanOrEqual(MAX_TILES);
    // Le rectangle contient l'étendue repérée et le point de départ, à l'échelle du zoom choisi.
    const k = 2 ** (FINEST_Z - SCOUT_Z);
    expect(r.x0).toBeLessThanOrEqual((rect.x0 + 580 / 256) * k);
    expect(r.x0 + r.tx).toBeGreaterThanOrEqual((rect.x0 + 620 / 256) * k);
    expect(r.y0).toBeLessThanOrEqual((rect.y0 + 700 / 256) * k);
    expect(r.y0 + r.ty).toBeGreaterThanOrEqual((rect.y0 + 760 / 256) * k);
  });

  it("une eau qui n'a rien noyé au repérage se joue quand même, finement, autour du départ", () => {
    const r = finalRect(base);
    expect(r.z).toBe(FINEST_Z);
    const k = 2 ** (FINEST_Z - SCOUT_Z);
    const sx = (rect.x0 + base.seed.px / 256) * k;
    expect(r.x0).toBeLessThanOrEqual(sx);
    expect(r.x0 + r.tx).toBeGreaterThan(sx);
  });

  it("un calcul trop cher à la maille fine descend d'un cran, puis de deux", () => {
    const box = { x0: 560, y0: 600, x1: 700, y1: 900 };
    // Le coût croît comme le cube de la finesse : ×8 par cran.
    expect(finalRect({ ...base, box, cellSteps: MAX_CELL_STEPS / 64 }).z).toBe(FINEST_Z);
    expect(finalRect({ ...base, box, cellSteps: MAX_CELL_STEPS / 60 }).z).toBe(FINEST_Z - 1);
    expect(finalRect({ ...base, box, cellSteps: MAX_CELL_STEPS / 7 }).z).toBe(SCOUT_Z);
    expect(finalRect({ ...base, box, cellSteps: MAX_CELL_STEPS / 7 })).toBe(rect);
  });

  it("une crue trop étendue pour la maille fine descend d'un cran", () => {
    // Presque tout le relief du repérage : 5 × 5 tuiles, soit 20 × 20 à la maille fine.
    const r = finalRect({ ...base, box: { x0: 40, y0: 40, x1: 1240, y1: 1240 } });
    expect(r.z).toBeLessThan(FINEST_Z);
    expect(r.tx * r.ty).toBeLessThanOrEqual(MAX_TILES);
  });

  it("quand l'eau sortait déjà du repérage, le calcul garde ce relief, le plus large", () => {
    expect(finalRect({ ...base, box: { x0: 0, y0: 500, x1: 700, y1: 800 }, truncated: true })).toBe(rect);
  });
});

describe("entre le simulateur et la fiche du registre", () => {
  const barrage: FloodSetup = { source: "dam", peakQ: 1500, durationH: 6, volumeHm3: 53, damHeightM: 60, horizonH: 6 };

  it("une hypothèse ne porte que ce que sa source demande, et se relit sans rien perdre", () => {
    expect(paramsOf({ ...FLOOD_DEFAULTS })).toEqual({ source: "river", flow: 1500, durationH: 6, horizonH: 6 });
    expect(paramsOf({ ...barrage, source: "lake", durationH: 12 })).toEqual({ source: "lake", volumeHm3: 53, durationH: 12, horizonH: 6 });
    expect(paramsOf(barrage)).toEqual({ source: "dam", volumeHm3: 53, damHeightM: 60, horizonH: 6 });
    // Aller et retour : les réglages de la fiche reviennent, ce qu'elle ne dit pas garde la valeur courante.
    const relu = setupOf(paramsOf(barrage), FLOOD_DEFAULTS);
    expect(relu).toEqual({ ...barrage, peakQ: FLOOD_DEFAULTS.peakQ, durationH: FLOOD_DEFAULTS.durationH });
    expect(hypothesisKey(relu)).toBe(hypothesisKey(barrage));
    // Les nombres de la fiche sont repris tels quels : 38,88 Mm³ ne devient pas 38,9.
    expect(setupOf({ source: "lake", volumeHm3: 38.88, durationH: 12, horizonH: 12 }, FLOOD_DEFAULTS).volumeHm3).toBe(38.88);
    // Une source inconnue se lit comme une crue de rivière ; un horizon hors bornes y revient.
    expect(setupOf({ source: "pluie", horizonH: 400 } as never, FLOOD_DEFAULTS)).toMatchObject({ source: "river", horizonH: boundsOf("horizonH").max });
  });

  it("changer un réglage qui ne va pas avec la source ne périme pas le calcul", () => {
    expect(hypothesisKey({ ...barrage, peakQ: 9000, durationH: 40 })).toBe(hypothesisKey(barrage));
    expect(hypothesisKey({ ...barrage, damHeightM: 61 })).not.toBe(hypothesisKey(barrage));
    expect(hypothesisKey({ ...barrage, horizonH: 7 })).not.toBe(hypothesisKey(barrage));
    expect(hypothesisKey({ ...barrage, source: "lake" })).not.toBe(hypothesisKey(barrage));
    for (const source of ["river", "lake", "dam"] as const) expect(SETUP_KEYS[source]).toHaveLength(2);
  });

  it("des réglages tapés à la main rentrent dans les bornes du registre", () => {
    const t = tidy({ source: "dam", peakQ: 1e9, durationH: 0, volumeHm3: 12.345, damHeightM: NaN, horizonH: 99 });
    expect(t).toEqual({ source: "dam", peakQ: boundsOf("peakQ").max, durationH: boundsOf("durationH").min, volumeHm3: 12.3, damHeightM: boundsOf("damHeightM").min, horizonH: boundsOf("horizonH").max });
  });

  it("un résultat n'appartient qu'à la fiche dont il a joué l'hypothèse et le point", () => {
    const run = { setup: barrage, origin: [-8.13, 31.36] as [number, number] };
    const fiche = { params: paramsOf(barrage), place: { ll: [-8.13, 31.36] } };
    expect(playedFor(run, fiche)).toBe(true);
    expect(playedFor(run, { ...fiche, params: { ...fiche.params, volumeHm3: 54 } })).toBe(false);
    expect(playedFor(run, { ...fiche, params: { ...fiche.params, horizonH: 12 } })).toBe(false);
    expect(playedFor(run, { ...fiche, place: { ll: [-8.14, 31.36] } })).toBe(false);
    expect(playedFor(run, { ...fiche, params: { source: "lake", volumeHm3: 53, durationH: 6, horizonH: 6 } })).toBe(false);
  });

  it("le registre reçoit des chiffres nommés avec leur unité, le contour, les lieux atteints, et jamais de population", () => {
    const anneau: [number, number][] = [[-8.1, 31.4], [-8.0, 31.4], [-8.0, 31.5], [-8.1, 31.4]];
    const sum: FloodSummary = {
      floodedKm2: 95.123,
      byClass: [15.5, 11.5, 8.8, 11.7, 22.4, 25.2],
      unsafeKm2: 68.14,
      maxDepth: 19.74,
      peakQ: 18482.4,
      volumeIn: 53e6,
      volumeGround: 52.9e6,
      volumeSea: 0,
      volumeEdge: 0,
      truncated: false,
      reached: [{ id: "c:Souihla", kind: "city", name: "Souihla", minutes: 116.4, depth: 1.84, cls: 5 }],
      ring: anneau,
      box: { x0: 0, y0: 0, x1: 10, y1: 10 },
    };
    expect(BUILDINGS_FROM).toBe(5);
    expect(buildingsKm2(sum)).toBeCloseTo(47.6, 6);
    const r = resultOf({ summary: sum });
    expect(r.model).toBe("inertial");
    expect(r.exposed).toBeNull();
    expect(r.figures).toEqual([
      { key: "flooded_km2", value: 95.12, unit: "km2" },
      { key: "unsafe_km2", value: 68.14, unit: "km2" },
      { key: "buildings_km2", value: 47.6, unit: "km2" },
      { key: "max_depth", value: 19.7, unit: "m" },
      { key: "peak_flow", value: 18482, unit: "m3s" },
      { key: "volume_in", value: 53, unit: "hm3" },
      { key: "first_reach", value: 116, unit: "min" },
    ]);
    expect(r.reached).toEqual([{ kind: "city", id: "c:Souihla", name: "Souihla", minutes: 116, value: 1.8, unit: "m" }]);
    expect(r.zones).toEqual([{ key: "flooded", ring: anneau, km2: 95.12 }]);
    // Ce qui n'est pas resté à terre n'est dit que quand il y en a ; au plus soixante lieux, les premiers atteints.
    const mer = resultOf({ summary: { ...sum, volumeSea: 4.2e6, volumeEdge: 1.26e6, reached: Array.from({ length: 75 }, (_, k) => ({ ...sum.reached[0], id: `c:${k}`, minutes: k })) } });
    expect(mer.figures.filter((f) => f.key === "volume_sea" || f.key === "volume_lost")).toEqual([
      { key: "volume_sea", value: 4.2, unit: "hm3" },
      { key: "volume_lost", value: 1.26, unit: "hm3" },
    ]);
    expect(mer.reached).toHaveLength(60);
    // Un calcul qui court encore n'a pas de bilan : rien à enregistrer ; une crue qui n'inonde rien n'a pas de contour.
    expect(resultOf({ summary: null })).toEqual({ model: "inertial", figures: [], reached: [], zones: [], exposed: null });
    expect(resultOf({ summary: { ...sum, ring: null, reached: [] } }).zones).toEqual([]);
  });
});
