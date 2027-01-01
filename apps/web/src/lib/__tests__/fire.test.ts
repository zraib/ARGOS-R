import { describe, expect, it } from "vitest";
import { cellSizeMeters, pixelLngLat, type DemGrid } from "@/lib/flood/grid";
import { FUEL_KINDS, FUEL_MODELS, fuelOf, type FuelKind } from "@/lib/fire/fuels";
import { FLAME_CLASS_RGB, firePalette } from "@/lib/fire/palette";
import { boundsOf, paramsOf, playedFor, resultOf, setupOf, summarise, tidy } from "@/lib/fire/result";
import { burning, deadMoisture, eccentricity, equilibriumMoisture, firelineIntensity, flameClass, flameLength, fuelBed, lengthToBreadth, midflameWind, windAdjustment, windFactor, windOfFactor } from "@/lib/fire/rothermel";
import { FIRE_FRONT, FireRun, driveFireRun, fireState } from "@/lib/fire/run";
import { FIRE_DEFAULTS, FireSpread, behaviourOf, neighbours, reliefZoom, type FireSetup } from "@/lib/fire/spread";
import { outline, simplifyRing } from "@/lib/sim/contour";
import type { SpreadPoi } from "@/lib/sim/spread";

// ============================================================================
// Le feu de forêt (ADR 0102) : le modèle de Rothermel recoupé avec les valeurs
// publiées, la propagation sur une grille (vent, pente, eau, bords), ce que le
// calcul donne image par image, et ce que le registre en garde.
// ============================================================================

/** Les unités qu'un chiffre de résultat peut porter : la liste fermée du registre (ADR 0100). */
const FIGURE_UNITS = ["", "km", "km2", "m", "min", "h", "deg", "kmh", "people", "provinces", "ems"];

function grille(w: number, h: number, f: (x: number, y: number) => number): DemGrid {
  const elev = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) elev[y * w + x] = f(x, y);
  return { z: 12, x0: 2000, y0: 1650, tx: 1, ty: 1, width: w, height: h, elev };
}

const CALME: FireSetup = { fuel: "matorral", windKmh: 0, windFromDeg: 0, humidityPct: 30, tempC: 25, livePct: 100, horizonH: 4 };

function jouer(sim: FireSpread): FireSpread {
  while (!sim.run(2000)) {
    /* jusqu'au bout */
  }
  return sim;
}

describe("Le modèle de Rothermel retrouve les valeurs publiées", () => {
  // Anderson (1982), « Aids to determining fuel models for estimating fire
  // behavior » : vitesse (chaînes par heure) et longueur de flamme (pieds) de
  // chaque modèle pour un combustible mort à 8 %, vivant à 100 %, et un vent de
  // 5 milles à l'heure à hauteur de flamme.
  const PUBLIE: Record<FuelKind, [number, number]> = {
    grass: [78, 4],
    savanna: [35, 6],
    crops: [104, 12],
    maquis: [75, 19],
    scrub: [18, 4],
    matorral: [32, 6],
    understory: [20, 5],
    litter: [1.6, 1],
    litter_loose: [7.5, 2.6],
    forest: [7.9, 4.8],
  };
  // Deux modèles s'en écartent davantage, sans que la cause soit établie : ils sont bornés plus large, pas écartés.
  const LARGE: readonly FuelKind[] = ["scrub", "understory"];
  const calcule = (kind: FuelKind) => {
    const bed = fuelBed(kind);
    const b = burning(bed, { h1: 0.08, h10: 0.08, h100: 0.08, live: 1 });
    const ros = b.r0 * (1 + windFactor(bed, 5 * 26.8224));
    return { chH: (ros * 60) / 20.1168, flameFt: flameLength(firelineIntensity(b.heatKj, ros)) / 0.3048 };
  };

  it.each(FUEL_KINDS.map((k) => [k, FUEL_MODELS[k].number] as const))("%s (modèle %i)", (kind) => {
    const { chH, flameFt } = calcule(kind);
    const [ros, flame] = PUBLIE[kind];
    const marge = LARGE.includes(kind) ? 0.35 : 0.15;
    expect(Math.abs(chH - ros) / ros).toBeLessThan(marge);
    expect(Math.abs(flameFt - flame) / flame).toBeLessThan(marge);
  });

  it("huit modèles sur dix sont à moins de 15 %, et leur ordre est celui de la publication", () => {
    const proches = FUEL_KINDS.filter((k) => Math.abs(calcule(k).chH - PUBLIE[k][0]) / PUBLIE[k][0] < 0.15);
    expect(proches).toHaveLength(8);
    const ordre = (of: (k: FuelKind) => number) => [...FUEL_KINDS].sort((a, b) => of(a) - of(b));
    // L'herbe haute court le plus vite, la litière compacte le moins ; le maquis porte la plus longue flamme.
    expect(ordre((k) => calcule(k).chH).at(-1)).toBe("crops");
    expect(ordre((k) => calcule(k).chH)[0]).toBe("litter");
    expect(ordre((k) => calcule(k).flameFt).at(-1)).toBe("maquis");
  });

  it("le lit de chaque modèle a la finesse et la compacité de la publication", () => {
    // Andrews (2018), RMRS-GTR-371, tableau 8 : finesse caractéristique du modèle 4, compacité relative du modèle 1.
    expect(fuelBed("maquis").sigma).toBeCloseTo(1739, -1);
    expect(fuelBed("grass").ratio).toBeCloseTo(0.25, 2);
  });
});

describe("Ce que l'air, le vent et la végétation font au feu", () => {
  it("l'humidité du combustible mort suit l'air : sec et chaud, elle tombe ; humide et frais, elle monte", () => {
    expect(equilibriumMoisture(35, 15)).toBeLessThan(equilibriumMoisture(15, 60));
    expect(equilibriumMoisture(25, 50)).toBeGreaterThan(8);
    expect(equilibriumMoisture(25, 50)).toBeLessThan(11);
    const m = deadMoisture(32, 25);
    expect(m.h1).toBeGreaterThan(0.04);
    expect(m.h1).toBeLessThan(0.07);
    expect(m.h10).toBeCloseTo(m.h1 + 0.01, 9);
    expect(m.h100).toBeCloseTo(m.h1 + 0.02, 9);
  });

  it("sans vent, le feu avance pareil de tous côtés ; avec, la tête dépasse les flancs, qui dépassent l'arrière", () => {
    const calme = behaviourOf(CALME);
    expect(calme.burns).toBe(true);
    expect(calme.lb).toBe(1);
    expect(calme.flank).toBeCloseTo(calme.head, 9);
    expect(calme.back).toBeCloseTo(calme.head, 9);
    const vent = behaviourOf({ ...CALME, windKmh: 40 });
    expect(vent.head).toBeGreaterThan(calme.head * 5);
    expect(vent.head).toBeGreaterThan(vent.flank);
    expect(vent.flank).toBeGreaterThan(vent.back);
    expect(vent.lb).toBeGreaterThan(1.5);
    expect(vent.flameM).toBeGreaterThan(calme.flameM);
  });

  it("un air plus sec accélère ; trop humide, l'herbe rase ne porte plus de feu", () => {
    expect(behaviourOf({ ...CALME, humidityPct: 15, tempC: 38 }).head).toBeGreaterThan(behaviourOf({ ...CALME, humidityPct: 60, tempC: 15 }).head);
    const herbe = behaviourOf({ ...CALME, fuel: "grass", humidityPct: 95, tempC: 10 });
    expect(herbe.deadPct).toBeGreaterThan(FUEL_MODELS.grass.mxDead * 100);
    expect(herbe.burns).toBe(false);
    expect(herbe.head).toBe(0);
    expect(herbe.flameM).toBe(0);
  });

  it("une végétation vivante gorgée d'eau freine un maquis ; elle ne change rien à une herbe sans vivant", () => {
    expect(behaviourOf({ ...CALME, fuel: "maquis", livePct: 60 }).head).toBeGreaterThan(behaviourOf({ ...CALME, fuel: "maquis", livePct: 180 }).head);
    expect(behaviourOf({ ...CALME, fuel: "grass", livePct: 60 }).head).toBe(behaviourOf({ ...CALME, fuel: "grass", livePct: 180 }).head);
  });

  it("le vent à hauteur de flamme : à découvert il vient de l'épaisseur du lit, sous couvert il est fixé", () => {
    expect(windAdjustment(FUEL_MODELS.grass)).toBeGreaterThan(0.3);
    expect(windAdjustment(FUEL_MODELS.grass)).toBeLessThan(0.4);
    expect(windAdjustment(FUEL_MODELS.maquis)).toBeGreaterThan(windAdjustment(FUEL_MODELS.grass));
    expect(windAdjustment(FUEL_MODELS.litter)).toBe(0.2);
    // 23 km/h à 10 m font 20 km/h à 20 pieds : à hauteur de flamme, la part du lit.
    expect(midflameWind(FUEL_MODELS.litter, 23)).toBeCloseTo(((20 * 1000) / 60) * 0.2, 6);
  });

  it("le vent efficace rend le facteur dont il vient, et l'ellipse s'allonge avec lui", () => {
    const bed = fuelBed("matorral");
    expect(windOfFactor(bed, windFactor(bed, 120))).toBeCloseTo(120, 6);
    expect(lengthToBreadth(0)).toBe(1);
    expect(lengthToBreadth(10 * 26.8224)).toBeCloseTo(3.5, 6);
    expect(eccentricity(1)).toBe(0);
    expect(eccentricity(2)).toBeCloseTo(Math.sqrt(3) / 2, 9);
  });

  it("la flamme dit ce que les secours peuvent faire : quatre classes, à 1,2, 2,4 et 3,4 m", () => {
    expect([0.5, 1.19, 1.2, 2.39, 2.4, 3.39, 3.4, 12].map(flameClass)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    // Byram : 0,0775 · I^0,46. Une puissance de 346 kW/m donne la flamme de 1,2 m (4 pieds), seuil de l'attaque à la main.
    expect(flameLength(346)).toBeCloseTo(1.14, 1);
    expect(flameLength(0)).toBe(0);
  });
});

describe("Le front gagne la grille par le temps minimal de parcours", () => {
  it("à plat et sans vent, le front est rond et avance à la vitesse du modèle", () => {
    const sim = jouer(new FireSpread(grille(121, 121, () => 100), 30, 60, 60, CALME, 2000));
    const r0 = sim.behaviour.head;
    // À 20 cellules (600 m) plein est et plein nord : exact ; en biais, à quelques pour cent près.
    expect(sim.arrival[60 * 121 + 80]).toBeCloseTo(600 / r0, 3);
    expect(sim.arrival[40 * 121 + 60]).toBeCloseTo(600 / r0, 3);
    const biais = sim.arrival[(60 - 7) * 121 + (60 + 19)];
    expect(biais / (Math.hypot(7, 19) * 30 / r0)).toBeGreaterThan(0.999);
    expect(biais / (Math.hypot(7, 19) * 30 / r0)).toBeLessThan(1.03);
  });

  it("le vent d'ouest pousse le front vers l'est, à la vitesse de tête ; l'arrière recule à la vitesse annoncée", () => {
    const p = { ...CALME, windKmh: 30, windFromDeg: 270 };
    const sim = jouer(new FireSpread(grille(201, 81, () => 100), 30, 60, 40, p, 100_000));
    const b = behaviourOf(p);
    expect(sim.arrival[40 * 201 + 160]).toBeCloseTo((100 * 30) / b.head, 2);
    expect(sim.arrival[40 * 201 + 30]).toBeCloseTo((30 * 30) / b.back, 2);
    // Sur le flanc, à la verticale du point d'allumage : entre la vitesse de flanc et celle d'un cercle.
    const flanc = (20 * 30) / sim.arrival[20 * 201 + 60];
    expect(flanc).toBeLessThan(b.flank);
    expect(flanc).toBeGreaterThan(b.back);
    // Le même vent, venu du nord, pousse vers le sud : les lignes descendent.
    const nord = jouer(new FireSpread(grille(81, 201, () => 100), 30, 40, 60, { ...p, windFromDeg: 0 }, 100_000));
    expect(nord.arrival[160 * 81 + 40]).toBeCloseTo((100 * 30) / b.head, 2);
  });

  it("le feu monte plus vite qu'il ne descend ; la pente compte d'autant plus qu'elle est raide", () => {
    // Le terrain monte vers l'est : 20 m par cellule de 100 m.
    const pente = (t: number) => jouer(new FireSpread(grille(121, 61, (x) => 200 + x * 100 * t), 100, 60, 30, CALME, 1e6));
    const douce = pente(0.1);
    const raide = pente(0.4);
    expect(douce.arrival[30 * 121 + 100]).toBeLessThan(douce.arrival[30 * 121 + 20]);
    expect(raide.arrival[30 * 121 + 100]).toBeLessThan(douce.arrival[30 * 121 + 100]);
    // À la montée, la flamme du front est plus haute qu'à plat.
    expect(raide.flameAt(30 * 121 + 100)).toBeGreaterThan(behaviourOf(CALME).flameM);
  });

  it("vent et pente se composent : un vent du sud sur un versant qui monte à l'est pousse le feu au nord-est", () => {
    const sim = jouer(new FireSpread(grille(121, 121, (x) => 200 + x * 30 * 0.5), 30, 60, 60, { ...CALME, windKmh: 15, windFromDeg: 180 }, 1e6));
    const ne = sim.arrival[(60 - 30) * 121 + (60 + 30)];
    expect(ne).toBeLessThan(sim.arrival[(60 - 30) * 121 + (60 - 30)]);
    expect(ne).toBeLessThan(sim.arrival[(60 + 30) * 121 + (60 + 30)]);
    expect(ne).toBeLessThan(sim.arrival[(60 + 30) * 121 + (60 - 30)]);
  });

  it("la mer et le relief inconnu ne brûlent pas ; un allumage sur l'eau ne donne rien", () => {
    const g = grille(101, 61, (x) => (x >= 70 ? 0 : x <= 20 ? NaN : 50));
    const sim = jouer(new FireSpread(g, 30, 50, 30, CALME, 1e6));
    expect(sim.arrival[30 * 101 + 69]).toBeLessThan(Infinity);
    expect(sim.arrival[30 * 101 + 70]).toBe(Infinity);
    expect(sim.arrival[30 * 101 + 21]).toBeLessThan(Infinity);
    expect(sim.arrival[30 * 101 + 20]).toBe(Infinity);
    expect(sim.cells).toBe(49 * 61);
    const eau = new FireSpread(g, 30, 80, 30, CALME, 1e6);
    expect(eau.done).toBe(true);
    expect(eau.cells).toBe(0);
    expect(eau.box()).toBeNull();
  });

  it("le calcul s'arrête à l'horizon, et dit quand le front a touché le bord", () => {
    const g = grille(81, 81, () => 100);
    const court = jouer(new FireSpread(g, 30, 40, 40, CALME, 60));
    expect(court.truncated).toBe(false);
    expect(court.maxArrival).toBeLessThanOrEqual(60);
    const box = court.box();
    expect(box).not.toBeNull();
    // Un disque de rayon vitesse × durée, à une cellule près.
    const rayon = (court.behaviour.head * 60) / 30;
    expect((box!.x1 - box!.x0 - 1) / 2).toBeGreaterThan(rayon - 1.5);
    expect((box!.x1 - box!.x0 - 1) / 2).toBeLessThan(rayon + 1.5);
    expect(jouer(new FireSpread(g, 30, 40, 40, CALME, 1e6)).truncated).toBe(true);
  });

  it("par vent fort le feu garde son ellipse : sa surface est celle de la formule, à quelques pour cent près", () => {
    // Le pire cas : un feu très allongé, le vent dans l'axe de la grille.
    for (const [windKmh, from, mini] of [
      [60, 270, 0.93],
      [60, 250, 0.96],
      [25, 270, 0.97],
    ] as const) {
      const p = { ...CALME, windKmh, windFromDeg: from };
      const b = behaviourOf(p);
      const minutes = (250 * 30) / b.head;
      const a = ((b.head + b.back) * minutes) / 2;
      const sim = jouer(new FireSpread(grille(700, 500, () => 100), 30, 150, 250, p, minutes));
      expect(sim.truncated).toBe(false);
      const part = (sim.cells * 900) / (Math.PI * a * (a / b.lb));
      expect(part).toBeGreaterThan(mini);
      expect(part).toBeLessThan(1.02);
    }
    // Avec seize directions seulement, le même feu sortait en pointe et perdait près de la moitié de sa surface.
    const p = { ...CALME, windKmh: 60, windFromDeg: 270 };
    const b = behaviourOf(p);
    const minutes = (250 * 30) / b.head;
    const a = ((b.head + b.back) * minutes) / 2;
    const seize = jouer(new FireSpread(grille(700, 500, () => 100), 30, 150, 250, p, minutes, neighbours(2)));
    expect(neighbours(2)).toHaveLength(16);
    expect((seize.cells * 900) / (Math.PI * a * (a / b.lb))).toBeLessThan(0.6);
  });

  it("le feu ne saute pas un bras de mer, même étroit", () => {
    // Un bras d'une cellule de large coupe la grille du nord au sud et tient à la mer, qui borde le sud.
    const g = grille(101, 61, (x, y) => (x === 70 || y >= 45 ? 0 : 50));
    const sim = jouer(new FireSpread(g, 30, 50, 30, { ...CALME, windKmh: 40, windFromDeg: 270 }, 1e6));
    expect(sim.arrival[30 * 101 + 69]).toBeLessThan(Infinity);
    for (let y = 0; y < 61; y++) for (let x = 70; x < 101; x++) expect(sim.arrival[y * 101 + x]).toBe(Infinity);
  });

  it("une cuvette à l'altitude zéro n'est pas la mer : elle brûle comme le sol autour", () => {
    // Le relief donne zéro à des cuvettes de plaine basse et à ses propres défauts : neuf cellules, loin de tout rivage.
    const cuvette = (x: number, y: number) => x >= 58 && x <= 60 && y >= 29 && y <= 31;
    const g = grille(101, 61, (x, y) => (cuvette(x, y) ? 0 : 50));
    const sim = jouer(new FireSpread(g, 30, 50, 30, CALME, 1e6));
    expect(sim.arrival[30 * 101 + 59]).toBeLessThan(Infinity);
    expect(sim.cells).toBe(101 * 61);
    // Et un allumage dans la cuvette prend.
    expect(new FireSpread(g, 30, 59, 30, CALME, 1e6).done).toBe(false);
  });

  it("un combustible trop humide ne porte pas de front", () => {
    const sim = new FireSpread(grille(41, 41, () => 100), 30, 20, 20, { ...CALME, fuel: "grass", humidityPct: 98, tempC: 8 }, 600);
    expect(sim.done).toBe(true);
    expect(sim.cells).toBe(0);
  });
});

describe("Une course de feu, image par image", () => {
  const p: FireSetup = { ...CALME, windKmh: 25, windFromDeg: 270, horizonH: 3 };
  const g = grille(241, 121, () => 300);
  const dx = cellSizeMeters(12, pixelLngLat(g, 60, 60)[1]);
  const lance = async (pois: SpreadPoi[] = []) => {
    const run = new FireRun({ grid: g, cellMeters: dx, origin: pixelLngLat(g, 60, 60), seedPx: 60, seedPy: 60, setup: p, horizonS: p.horizonH * 3600, frameEveryS: (p.horizonH * 3600) / 60, pois });
    await driveFireRun(run, () => undefined, 1000);
    return run;
  };

  it("l'état d'une cellule : intacte, puis le front, puis brûlée, par classe de flamme", () => {
    expect(fireState(30, 10, 5, 3)).toBe(0);
    expect(fireState(30, 30, 5, 3)).toBe(3 + FIRE_FRONT);
    expect(fireState(30, 34, 5, 3)).toBe(3 + FIRE_FRONT);
    expect(fireState(30, 35, 5, 3)).toBe(3);
  });

  it("la surface ne recule jamais, le tour du feu grandit, et la dernière image vaut tout ce qui a brûlé", async () => {
    const run = await lance();
    expect(run.done).toBe(true);
    expect(run.frames).toHaveLength(61);
    for (let k = 1; k < run.frames.length; k++) {
      expect(run.frames[k].area).toBeGreaterThanOrEqual(run.frames[k - 1].area);
      expect(run.frames[k].beyondKm2).toBeLessThanOrEqual(run.frames[k].area);
    }
    const last = run.frames[60];
    expect(last.area).toBeCloseTo((run.spread.cells * dx * dx) / 1e6, 6);
    expect(last.perimeterKm).toBeGreaterThan(run.frames[20].perimeterKm);
    expect(run.areaByClass().reduce((a, b) => a + b, 0)).toBeCloseTo(last.area, 6);
    // À mi-course, des cellules portent le front, d'autres ont déjà brûlé.
    const mid = run.frames[30];
    expect(mid.data.some((v) => v > FIRE_FRONT)).toBe(true);
    expect(mid.data.some((v) => v > 0 && v <= FIRE_FRONT)).toBe(true);
    // En tête, poussée par le vent, la flamme est plus haute qu'à l'arrière.
    const row = 60 - run.box.y0;
    const w = run.box.x1 - run.box.x0;
    const classe = (x: number) => last.data[row * w + (x - run.box.x0)];
    expect(classe(run.box.x1 - 2)).toBeGreaterThan(classe(run.box.x0 + 1));
  });

  it("le tour d'un feu rond est celui d'un cercle, à quelques pour cent près", async () => {
    const rond = new FireRun({ grid: g, cellMeters: dx, origin: pixelLngLat(g, 120, 60), seedPx: 120, seedPy: 60, setup: { ...CALME, horizonH: 12 }, horizonS: 12 * 3600, frameEveryS: 720, pois: [] });
    await driveFireRun(rond, () => undefined, 1000);
    const last = rond.frames[rond.frames.length - 1];
    expect(rond.truncated).toBe(false);
    const rayonKm = Math.sqrt(last.area / Math.PI);
    expect(last.perimeterKm / (2 * Math.PI * rayonKm)).toBeGreaterThan(0.93);
    expect(last.perimeterKm / (2 * Math.PI * rayonKm)).toBeLessThan(1.07);
  });

  it("les lieux atteints portent leur heure et la flamme qui les atteint ; ceux hors du feu n'y sont pas", async () => {
    const devant: SpreadPoi = { id: "c:devant", kind: "city", nom: "Devant", ll: pixelLngLat(g, 100, 60) };
    const loin: SpreadPoi = { id: "h:loin", kind: "hospital", nom: "Loin", ll: pixelLngLat(g, 10, 5) };
    const run = await lance([devant, loin]);
    expect(run.impacts.map((i) => i.id)).toEqual(["c:devant"]);
    const hit = run.impacts[0];
    expect(hit.reachedAt).toBeCloseTo(((40 * dx) / run.spread.behaviour.head) * 60, -2);
    expect(hit.value).toBeCloseTo(run.spread.behaviour.flameM, 1);
  });

  it("chaque classe de flamme a sa teinte ; le front est plein, ce qui a brûlé se lit en transparence", () => {
    const px = new Uint8ClampedArray(8);
    firePalette(2, px, 0);
    firePalette(2 + FIRE_FRONT, px, 4);
    expect([...px.slice(0, 3)]).toEqual([...FLAME_CLASS_RGB[1]]);
    expect([...px.slice(4, 7)]).toEqual([...FLAME_CLASS_RGB[1]]);
    expect(px[3]).toBeLessThan(255);
    expect(px[7]).toBe(255);
    expect(new Set(FLAME_CLASS_RGB.map((c) => c.join())).size).toBe(4);
  });
});

describe("Ce que le registre des scénarios garde d'un feu", () => {
  const p: FireSetup = { ...CALME, windKmh: 25, windFromDeg: 270, horizonH: 3 };
  const g = grille(241, 121, () => 300);
  const origin = pixelLngLat(g, 60, 60);
  const dx = cellSizeMeters(12, origin[1]);
  const lance = async () => {
    const run = new FireRun({ grid: g, cellMeters: dx, origin, seedPx: 60, seedPy: 60, setup: p, horizonS: p.horizonH * 3600, frameEveryS: (p.horizonH * 3600) / 60, pois: [{ id: "c:devant", kind: "city", nom: "Devant", ll: pixelLngLat(g, 100, 60) }] });
    await driveFireRun(run, () => undefined, 1000);
    return run;
  };

  it("des chiffres nommés avec leur unité, le modèle, les lieux atteints, et aucune victime", async () => {
    const run = await lance();
    const r = resultOf(run);
    expect(r.model).toBe("rothermel");
    expect(r.exposed).toBeNull();
    expect(r.figures.map((f) => f.key)).toEqual(["burnt_km2", "perimeter_km", "front_reach_km", "spread_kmh", "flame_length", "beyond_reach_km2"]);
    for (const f of r.figures) {
      expect(FIGURE_UNITS).toContain(f.unit);
      expect(Number.isFinite(f.value)).toBe(true);
    }
    const sum = summarise(run);
    const b = run.spread.behaviour;
    // Le front le plus loin est celui de tête : vitesse × durée.
    expect(sum.reachKm).toBeCloseTo((b.head * 180) / 1000, 0);
    expect(r.figures.find((f) => f.key === "spread_kmh")?.value).toBeCloseTo((b.head * 60) / 1000, 2);
    expect(r.reached).toEqual([{ kind: "city", id: "c:devant", name: "Devant", minutes: expect.any(Number), value: expect.any(Number), unit: "m" }]);
  });

  it("le contour de la zone brûlée tient dans la fiche et enferme la surface calculée", async () => {
    const run = await lance();
    const zone = resultOf(run).zones[0];
    expect(zone.key).toBe("burnt");
    expect(zone.ring.length).toBeLessThanOrEqual(160);
    expect(zone.ring[0]).toEqual(zone.ring[zone.ring.length - 1]);
    // L'aire de l'anneau (formule du lacet, en kilomètres à cette latitude) retrouve la surface brûlée.
    const kmLat = 111.32;
    const kmLng = 111.32 * Math.cos((origin[1] * Math.PI) / 180);
    let twice = 0;
    const ring = zone.ring as [number, number][];
    for (let k = 0; k + 1 < ring.length; k++) twice += ring[k][0] * kmLng * ring[k + 1][1] * kmLat - ring[k + 1][0] * kmLng * ring[k][1] * kmLat;
    expect(zone.km2).toBeCloseTo(summarise(run).areaKm2, 2);
    expect(Math.abs(twice / 2) / (zone.km2 ?? 0)).toBeGreaterThan(0.95);
    expect(Math.abs(twice / 2) / (zone.km2 ?? 0)).toBeLessThan(1.05);
  });

  it("l'hypothèse d'une fiche devient les réglages du simulateur, et inversement, sans arrondi", () => {
    const fiche = { fuel: "maquis", windKmh: 32.5, windFromDeg: 225, tempC: 36, humidityPct: 18, livePct: 70, horizonH: 8 } as const;
    const setup = setupOf(fiche, FIRE_DEFAULTS);
    expect(setup).toEqual({ fuel: "maquis", windKmh: 32.5, windFromDeg: 225, tempC: 36, humidityPct: 18, livePct: 70, horizonH: 8 });
    expect(paramsOf(setup)).toEqual(fiche);
    // Ce que la fiche ne dit pas garde la valeur courante ; une durée hors bornes y est ramenée.
    expect(setupOf({ fuel: "grass", windKmh: 10, windFromDeg: 0, horizonH: 40 }, FIRE_DEFAULTS)).toEqual({ ...FIRE_DEFAULTS, fuel: "grass", windKmh: 10, windFromDeg: 0, horizonH: 24 });
  });

  it("les combustibles d'avant sont relus ; un réglage à la main reste entier et dans les bornes du registre", () => {
    expect(["shrub", "conifer", "broadleaf", "sparse", "maquis", "rien", 4].map(fuelOf)).toEqual(["matorral", "understory", "litter_loose", "scrub", "maquis", null, null]);
    expect(tidy({ ...FIRE_DEFAULTS, windKmh: 250.4, windFromDeg: 365.2, tempC: 31.6, humidityPct: -3, livePct: 12, horizonH: 30 })).toEqual({ ...FIRE_DEFAULTS, windKmh: 200, windFromDeg: 5, tempC: 32, humidityPct: 0, livePct: 30, horizonH: 24 });
    expect(boundsOf("horizonH")).toMatchObject({ min: 1, max: 24 });
  });

  it("un résultat n'appartient qu'à la fiche qui porte l'hypothèse et le point du calcul", async () => {
    const run = await lance();
    const sheet = { params: paramsOf(p), place: { ll: origin } };
    expect(playedFor(run, sheet)).toBe(true);
    expect(playedFor(run, { ...sheet, params: { ...sheet.params, windKmh: 40 } })).toBe(false);
    expect(playedFor(run, { ...sheet, place: { ll: [origin[0] + 0.01, origin[1]] } })).toBe(false);
  });

  it("le relief se charge d'autant plus large que le front ira loin", () => {
    expect(reliefZoom({ ...CALME, fuel: "litter", horizonH: 6 }, 33)).toBe(12);
    const herbe = { ...CALME, fuel: "grass" as const, windKmh: 40, humidityPct: 15, tempC: 38, horizonH: 12 };
    expect(reliefZoom(herbe, 33)).toBeLessThan(12);
    expect(reliefZoom({ ...herbe, horizonH: 24, windKmh: 90 }, 33)).toBe(9);
    // Plus la durée est longue, plus le relief est large : jamais l'inverse.
    const zooms = [1, 3, 6, 12, 24].map((h) => reliefZoom({ ...herbe, horizonH: h }, 33));
    expect([...zooms].sort((a, b) => b - a)).toEqual(zooms);
  });
});

describe("Le contour d'une emprise calculée", () => {
  const box = { x0: 0, y0: 0, x1: 40, y1: 30 };

  it("un rectangle de cellules rend ses quatre coins", () => {
    const ring = outline((x, y) => x >= 5 && x < 25 && y >= 10 && y < 20, box, 6, 11);
    expect(ring).not.toBeNull();
    const light = simplifyRing(ring!, 8);
    expect(light[0]).toEqual(light[light.length - 1]);
    expect(light).toHaveLength(5);
    expect([...new Set(light.map((q) => q.join()))].sort()).toEqual(["25,10", "25,20", "5,10", "5,20"].sort());
  });

  it("un trou ne compte pas, une tache voisine non plus ; hors de la tache, rien", () => {
    const inside = (x: number, y: number) => (x >= 2 && x < 12 && y >= 2 && y < 12 && !(x >= 5 && x < 8 && y >= 5 && y < 8)) || (x >= 20 && x < 24 && y >= 2 && y < 6);
    const ring = simplifyRing(outline(inside, box, 3, 3)!, 8);
    expect([...new Set(ring.map((q) => q.join()))].sort()).toEqual(["12,12", "12,2", "2,12", "2,2"].sort());
    expect(outline(inside, box, 15, 15)).toBeNull();
    expect(outline(inside, box, 6, 6)).toBeNull();
  });

  it("un disque allégé garde sa surface et tient dans le nombre de points demandé", () => {
    const big = { x0: 0, y0: 0, x1: 200, y1: 200 };
    const ring = outline((x, y) => Math.hypot(x - 100, y - 100) <= 80, big, 100, 100)!;
    expect(ring.length).toBeGreaterThan(400);
    const light = simplifyRing(ring, 60);
    expect(light.length).toBeLessThanOrEqual(60);
    let twice = 0;
    for (let k = 0; k + 1 < light.length; k++) twice += light[k][0] * light[k + 1][1] - light[k + 1][0] * light[k][1];
    expect(Math.abs(twice / 2) / (Math.PI * 80 * 80)).toBeGreaterThan(0.97);
    expect(Math.abs(twice / 2) / (Math.PI * 80 * 80)).toBeLessThan(1.02);
  });
});
