import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { GRAVITY, decodeBathymetry, displayGrid, type BathyGrid } from "@/lib/tsunami/bathy";
import { paintSpread, type SpreadFrame } from "@/lib/sim/spread";
import { COAST_POINTS, cellOf, coastName, levelOf, median, shoreCells, shoreFactor, shoreNear } from "@/lib/tsunami/coast";
import { tsunamiPalette } from "@/lib/tsunami/palette";
import { TsunamiMirror } from "@/lib/tsunami/remote";
import { paramsOf, resultOf, setupOf, summarise, townNear } from "@/lib/tsunami/result";
import { ETA_FULL_M, ETA_REST, TsunamiRun, decodeEta, driveTsunamiRun, encodeEta, isochroneMinutes } from "@/lib/tsunami/run";
import { FAULTS, KNOWN_FAULTS, TSUNAMI_DEFAULTS, faultOutline, mechanismOf, momentMagnitude, ruptureOf, sourceFromMagnitude } from "@/lib/tsunami/source";
import { TsunamiTeller, readyOf } from "@/lib/tsunami/wire";
import { TsunamiSolver } from "@/lib/tsunami/swe";
import { TravelField } from "@/lib/tsunami/travel";

/** Un bassin d'essai à l'équateur : fond plat, bordé de terre ou ouvert. */
function basin(width: number, height: number, depthM: number, open = false): BathyGrid {
  const depth = new Float32Array(width * height).fill(depthM);
  if (!open) {
    for (let x = 0; x < width; x++) depth[x] = depth[(height - 1) * width + x] = 0;
    for (let y = 0; y < height; y++) depth[y * width] = depth[y * width + width - 1] = 0;
  }
  return { z: 6, x0: 30, y0: 32, tx: width / 256, ty: height / 256, width, height, depth };
}

const hump = (s: TsunamiSolver, cx: number, cy: number, sigma: number, amp = 1) => {
  for (let y = 1; y < s.height - 1; y++) {
    for (let x = 1; x < s.width - 1; x++) {
      const k = y * s.width + x;
      if (s.depth[k] > 0) s.eta[k] = amp * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * sigma * sigma));
    }
  }
};

/** Fait avancer le calcul jusqu'à `until` secondes et rend l'instant où la surface a bougé d'un centimètre en chaque cellule suivie. */
function firstMotion(s: TsunamiSolver, cells: number[], until: number): number[] {
  const at = cells.map(() => Infinity);
  while (s.t < until) {
    s.step();
    cells.forEach((k, i) => {
      if (at[i] === Infinity && Math.abs(s.eta[k]) > 0.01) at[i] = s.t;
    });
  }
  return at;
}

const real = (): BathyGrid => {
  const zipped = readFileSync(join(__dirname, "../../../public/data/bathymetrie-z6.bin.gz"));
  const raw = gunzipSync(zipped);
  return decodeBathymetry(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
};

describe("la propagation au large (Saint-Venant linéaire)", () => {
  it("avance à la vitesse √(g·h)", () => {
    const s = new TsunamiSolver(basin(400, 40, 4000));
    hump(s, 40, 20, 2);
    const row = 20 * s.width;
    const [near, far] = firstMotion(s, [row + 140, row + 300], 4000);
    const dt = far - near;
    const expected = (160 * s.cell[20]) / Math.sqrt(GRAVITY * 4000);
    expect(dt).toBeGreaterThan(expected * 0.95);
    expect(dt).toBeLessThan(expected * 1.05);
  });

  it("ralentit sur les petits fonds : deux fois moins vite par un fond quatre fois moindre", () => {
    const deep = new TsunamiSolver(basin(300, 30, 4000));
    const shallow = new TsunamiSolver(basin(300, 30, 1000));
    hump(deep, 30, 15, 2);
    hump(shallow, 30, 15, 2);
    const k = 15 * 300;
    const fast = firstMotion(deep, [k + 100, k + 200], 5200);
    const slow = firstMotion(shallow, [k + 100, k + 200], 5200);
    const a = fast[1] - fast[0];
    const b = slow[1] - slow[0];
    expect(b / a).toBeGreaterThan(1.9);
    expect(b / a).toBeLessThan(2.1);
  });

  it("garde le volume d'eau dans un bassin fermé", () => {
    const s = new TsunamiSolver(basin(120, 120, 2500));
    hump(s, 60, 60, 5, 2);
    const before = s.volume();
    for (let i = 0; i < 600; i++) s.step();
    expect(Math.abs(s.volume() - before) / before).toBeLessThan(1e-3);
    // Et reste stable : la surface ne dépasse jamais la bosse de départ.
    let top = 0;
    for (const e of s.eta) if (Math.abs(e) > top) top = Math.abs(e);
    expect(top).toBeLessThan(2);
  });

  it("laisse sortir l'onde par les bords du domaine", () => {
    const s = new TsunamiSolver(basin(160, 160, 3000, true));
    hump(s, 80, 80, 4, 1);
    while (s.t < 6000) s.step();
    let top = 0;
    for (const e of s.eta) if (Math.abs(e) > top) top = Math.abs(e);
    expect(top).toBeLessThan(0.03);
  });

  it("grandit en remontant vers la côte, comme la loi de Green le dit", () => {
    // Un canal dont le fond remonte de 4 000 m à 250 m : la hauteur doit doubler ((4000/250)^¼ = 2).
    const g = basin(400, 12, 4000);
    for (let y = 1; y < 11; y++) for (let x = 1; x < 399; x++) g.depth[y * 400 + x] = x < 100 ? 4000 : x > 300 ? 250 : 4000 - ((x - 100) / 200) * 3750;
    const s = new TsunamiSolver(g);
    // Une bosse large (σ = 12 cellules), uniforme en travers du canal.
    for (let y = 1; y < 11; y++) for (let x = 1; x < 399; x++) s.eta[y * 400 + x] = Math.exp(-((x - 45) ** 2) / (2 * 12 * 12));
    while (s.t < 8000) s.step();
    const k = 6 * 400;
    const ratio = s.peak[k + 340] / s.peak[k + 92];
    expect(ratio).toBeGreaterThan(1.8);
    expect(ratio).toBeLessThan(2.2);
  });
});

describe("la source", () => {
  it("retrouve les magnitudes publiées des failles du golfe de Cadix", () => {
    const published = { hsf: 8.3, mpf: 8.1, gbf: 8.1, pbf: 8.0, cwf: 8.6 };
    for (const key of KNOWN_FAULTS) expect(Math.abs(momentMagnitude(FAULTS[key]) - published[key]), key).toBeLessThan(0.07);
  });

  it("tire d'une magnitude une rupture qui porte ce moment", () => {
    for (const mw of [6.5, 7, 7.5, 8, 8.5]) expect(momentMagnitude(ruptureOf(mw))).toBeCloseTo(mw, 6);
    const r = ruptureOf(7.5);
    expect(r.lengthKm).toBeGreaterThan(80);
    expect(r.lengthKm).toBeLessThan(120);
    expect(r.slipM).toBeGreaterThan(1);
    expect(r.slipM).toBeLessThan(5);
  });

  it("reconnaît le mécanisme et dessine le plan autour de son centre", () => {
    expect(mechanismOf(90)).toBe("reverse");
    expect(mechanismOf(-100)).toBe("normal");
    expect(mechanismOf(170)).toBe("strike");
    const ring = faultOutline(FAULTS.hsf);
    const cx = ring.reduce((s, p) => s + p[0], 0) / 4;
    const cy = ring.reduce((s, p) => s + p[1], 0) / 4;
    expect(cx).toBeCloseTo(FAULTS.hsf.ll[0], 2);
    expect(cy).toBeCloseTo(FAULTS.hsf.ll[1], 2);
  });
});

describe("la côte", () => {
  it("donne le niveau du message selon la hauteur attendue", () => {
    expect(levelOf(0.1)).toBe("information");
    expect(levelOf(0.2)).toBe("advisory");
    expect(levelOf(0.5)).toBe("advisory");
    expect(levelOf(0.51)).toBe("watch");
    // Du large au pied de la côte (dix mètres de fond) : un fond seize fois plus profond double la hauteur.
    expect(shoreFactor(160)).toBeCloseTo(2, 9);
    expect(shoreFactor(10)).toBe(1);
    expect(shoreFactor(3)).toBe(1);
    expect(median([5, 1, 40])).toBe(5);
    expect(median([1, 3])).toBe(2);
    expect(median([])).toBe(0);
  });

  it("code une hauteur dans une image et la relit", () => {
    expect(encodeEta(0, 2)).toBe(128);
    expect(encodeEta(2, 2)).toBe(255);
    expect(encodeEta(-5, 2)).toBe(1);
    expect(decodeEta(encodeEta(0.5, 2), 2)).toBeCloseTo(0.5, 1);
    expect(decodeEta(encodeEta(-0.5, 2), 2)).toBeCloseTo(-0.5, 1);
    expect(isochroneMinutes(4 * 3600)).toEqual([15, 30, 60, 90, 120, 180]);
    expect(isochroneMinutes(40 * 60)).toEqual([15, 30]);
  });

  it("peint la mer au repos en transparent, la crête en rouge et le creux en bleu", () => {
    const px = (metres: number) => {
      const out = new Uint8ClampedArray(4);
      tsunamiPalette(encodeEta(metres, ETA_FULL_M), out, 0);
      return { r: out[0], g: out[1], b: out[2], a: out[3] };
    };
    // Deux centimètres : rien. Dix : une teinte légère. Un mètre : la pleine couleur.
    expect(px(0).a).toBe(0);
    expect(px(0.02).a).toBe(0);
    expect(px(-0.02).a).toBe(0);
    expect(px(0.1).a).toBeGreaterThan(0);
    expect(px(0.1).a).toBeLessThan(80);
    expect(px(1).a).toBeGreaterThan(220);
    expect(px(1).r).toBeGreaterThan(px(1).b + 100);
    expect(px(-1).b).toBeGreaterThan(px(-1).r + 100);
    // Un mètre a la même couleur d'un calcul à l'autre : l'échelle ne dépend pas de la source.
    expect(px(8)).toEqual(px(ETA_FULL_M));
  });

  it("ne fait pas passer par le creux une cellule que l'onde vient d'atteindre", () => {
    // Entre deux images, une cellule hors de la première et au repos dans la seconde reste au repos.
    const frame = (value: number): SpreadFrame => ({ t: 0, x0: 0, y0: 0, w: 1, h: 1, data: Uint8Array.of(value), area: 0 });
    const paint = (a: SpreadFrame, b: SpreadFrame) => {
      const out = new Uint8ClampedArray(4);
      paintSpread(out, 1, { x0: 0, y0: 0, x1: 1, y1: 1 }, a, b, 0.5, tsunamiPalette, true);
      return out[3];
    };
    expect(tsunamiPalette.rest).toBe(ETA_REST);
    expect(paint(frame(0), frame(ETA_REST))).toBe(0);
    expect(paint(frame(ETA_REST), frame(0))).toBe(0);
    // La terre (rien dans les deux images) reste vide ; une crête qui arrive se voit à moitié.
    expect(paint(frame(0), frame(0))).toBe(0);
    expect(paint(frame(0), frame(encodeEta(2, ETA_FULL_M)))).toBeGreaterThan(100);
  });

  it("nomme les villes du littoral dans la langue de l'écran", () => {
    const casa = COAST_POINTS.find((c) => c.id === "casablanca")!;
    expect(coastName(casa, "fr")).toBe("Casablanca");
    expect(coastName(casa, "ar")).toBe("الدار البيضاء");
    expect(coastName(COAST_POINTS.find((c) => c.id === "tanger")!, "en")).toBe("Tangier");
    for (const c of COAST_POINTS) expect(c.ar.length > 0 && c.en.length > 0, c.id).toBe(true);
  });

  it("traduit les réglages du simulateur en hypothèse de scénario, et retour", () => {
    // Une faille connue porte sa géométrie : la fiche ne garde que son nom et la durée.
    expect(paramsOf({ ...TSUNAMI_DEFAULTS, fault: "mpf", horizonH: 3 }, [-9, 35])).toEqual({ fault: "mpf", horizonH: 3 });
    expect(setupOf({ fault: "mpf", horizonH: 3 })).toEqual({ setup: { ...TSUNAMI_DEFAULTS, fault: "mpf", horizonH: 3 }, epicentre: null });
    // Un séisme libre se décrit en entier, épicentre compris.
    const free = { ...TSUNAMI_DEFAULTS, fault: "custom" as const, magnitude: 7.8, mechanism: "normal" as const, strikeDeg: 250, dipDeg: 60, topKm: 8, horizonH: 2 };
    const params = paramsOf(free, [-8.61234567, 35.1]);
    expect(params).toEqual({ fault: "custom", magnitude: 7.8, mechanism: "normal", strikeDeg: 250, dipDeg: 60, topKm: 8, srcLng: -8.6123, srcLat: 35.1, horizonH: 2 });
    expect(setupOf(params)).toEqual({ setup: free, epicentre: [-8.6123, 35.1] });
    // Une fiche sans épicentre : le simulateur attend qu'on le pose.
    expect(setupOf({ fault: "custom", magnitude: 7 }).epicentre).toBeNull();
  });
});

describe("la bathymétrie embarquée et un scénario entier", () => {
  const bathy = real();

  it("couvre la mer de Dakhla au golfe de Cadix, et trouve la mer devant chaque ville du littoral", () => {
    expect(bathy.width).toBe(1024);
    expect(bathy.height).toBe(1024);
    let deepest = 0;
    for (const d of bathy.depth) if (d > deepest) deepest = d;
    expect(deepest).toBeGreaterThan(5000);
    for (const p of COAST_POINTS) expect(shoreNear(bathy, p.ll[0], p.ll[1]).length, p.name).toBeGreaterThan(2);
    expect(shoreCells(bathy).length).toBeGreaterThan(2000);
    expect(displayGrid(bathy, 2)).toMatchObject({ z: 5, x0: 14, y0: 12, width: 512, height: 512 });
  });

  it("retrouve les temps de parcours publiés depuis l'épicentre de la faille du Fer à cheval", () => {
    // Omira et al. (2009, table 2), par tracé de rayons : Sagres 24 min, Lisbonne 30, Casablanca 48, Cadix 69.
    const solver = new TsunamiSolver(bathy);
    const at = cellOf(bathy, FAULTS.hsf.ll[0], FAULTS.hsf.ll[1])!;
    const field = new TravelField(bathy, solver.cell, [at.py * bathy.width + at.px]);
    while (!field.run(50_000)) {
      /* jusqu'au bout */
    }
    const minutes = (lng: number, lat: number) => Math.min(...shoreNear(bathy, lng, lat).map((k) => field.time[k])) / 60;
    const sagres = minutes(-8.94, 37.0);
    const lisbon = minutes(-9.42, 38.69);
    const casablanca = minutes(-7.63, 33.61);
    const cadiz = minutes(-6.3, 36.53);
    console.log(`depuis l'épicentre : Sagres ${sagres.toFixed(0)} min, Lisbonne ${lisbon.toFixed(0)}, Casablanca ${casablanca.toFixed(0)}, Cadix ${cadiz.toFixed(0)}`);
    // À un cinquième près : la grille a deux kilomètres de maille, et le plateau continental y est grossier.
    expect(Math.abs(sagres - 24) / 24).toBeLessThan(0.2);
    expect(Math.abs(casablanca - 48) / 48).toBeLessThan(0.2);
    expect(Math.abs(cadiz - 69) / 69).toBeLessThan(0.2);
    expect(lisbon).toBeGreaterThan(sagres);
  });

  it("joue la faille du Fer à cheval : les heures d'arrivée d'abord, puis la vague, en alerte de Tanger à Essaouira", async () => {
    const run = new TsunamiRun(bathy, FAULTS.hsf, 120 * 60);
    const phases: string[] = [];
    // L'écran suit le calcul par des messages (`wire.ts`) : un miroir les reçoit ici comme il les recevrait du fil de calcul.
    const teller = new TsunamiTeller(run);
    const mirror = new TsunamiMirror(run.source, run.horizonS, structuredClone(readyOf(run)), () => {});
    const sent = { isochrones: 0, shore: 0 };
    const t0 = performance.now();
    await driveTsunamiRun(
      run,
      (r) => {
        phases.push(r.phase);
        const message = structuredClone(teller.next());
        if (message.isochrones) sent.isochrones++;
        if (message.shore) sent.shore++;
        mirror.receive(message);
      },
      1000,
    );
    const ms = performance.now() - t0;
    expect(run.done).toBe(true);
    expect(run.wet).toBe(true);
    expect(run.frames.length).toBe(run.nFrames);
    // Les heures d'arrivée sont là avant la vague.
    expect(phases[0]).toBe("source");
    expect(phases).toContain("wave");
    expect(phases.at(-1)).toBe("done");
    // La déformation : quelques mètres de soulèvement, un creux derrière.
    expect(run.uplift).toBeGreaterThan(2);
    expect(run.uplift).toBeLessThan(8);
    expect(run.subsidence).toBeLessThan(-0.3);
    const of = (id: string) => run.coast.find((c) => c.id === id)!;
    const casa = of("casablanca");
    // Le plateau continental ralentit l'onde : trois quarts d'heure à une heure (48 min publiés depuis l'épicentre).
    expect(casa.arrivalS! / 60).toBeGreaterThan(40);
    expect(casa.arrivalS! / 60).toBeLessThan(60);
    expect(casa.level).toBe("watch");
    // Des mètres, pas des dizaines : la hauteur se lit au pied de la côte.
    expect(casa.heightM).toBeGreaterThan(2);
    expect(casa.heightM).toBeLessThan(12);
    for (const id of ["tanger", "rabat", "el-jadida", "safi", "essaouira"]) expect(of(id).level, id).toBe("watch");
    // L'ordre des arrivées suit la côte : Casablanca avant Agadir, Agadir avant Dakhla.
    expect(of("agadir").arrivalS!).toBeGreaterThan(casa.arrivalS!);
    expect(of("dakhla").arrivalS!).toBeGreaterThan(of("agadir").arrivalS!);
    expect(of("dakhla").arrivalS! / 60).toBeGreaterThan(120);
    // La Méditerranée est atteinte bien plus tard, et bien moins.
    expect(of("al-hoceima").arrivalS!).toBeGreaterThan(of("tanger").arrivalS!);
    expect(of("al-hoceima").heightM).toBeLessThan(casa.heightM / 3);
    expect(run.isochrones.map((i) => i.minutes).slice(0, 4)).toEqual([15, 30, 60, 90]);
    expect(run.isochrones.every((i) => i.segments.length > 0 && i.label !== null)).toBe(true);
    expect(run.shore.some((m) => m.level === "watch")).toBe(true);
    expect(run.impacts.map((i) => i.id)).toContain("casablanca");

    // Le miroir a tout ce que le calcul a produit, et lignes et trait de côte ne sont partis qu'une fois.
    expect(mirror.done).toBe(true);
    expect(mirror.phase).toBe("done");
    expect(mirror.frames.length).toBe(run.frames.length);
    expect(mirror.head).toBe(run.head);
    expect(mirror.frames.at(-1)).toEqual(run.frames.at(-1));
    expect(mirror.frames[40].data).toEqual(run.frames[40].data);
    expect(mirror.coast).toEqual(run.coast);
    expect(mirror.isochrones).toEqual(run.isochrones);
    expect(mirror.shore).toEqual(run.shore);
    expect(mirror.impacts).toEqual(run.impacts);
    expect(mirror.uplift).toBe(run.uplift);
    expect(mirror.grid).toMatchObject({ z: 5, width: 512, height: 512 });
    expect(sent).toEqual({ isochrones: 1, shore: 1 });
    // Les premières images ne couvrent que ce que l'onde a pu atteindre.
    expect(run.frames[1].w * run.frames[1].h).toBeLessThan(run.frames.at(-1)!.w * run.frames.at(-1)!.h);

    // Ce que le registre en garde : la côte éprouvée d'abord, puis l'ensemble ; ni victimes ni population exposée.
    const sum = summarise(mirror);
    expect(sum.highest!.heightM).toBeGreaterThanOrEqual(casa.heightM);
    expect(sum.first!.arrivalS!).toBeLessThanOrEqual(casa.arrivalS!);
    expect(sum.watch).toBeGreaterThan(8);
    expect(townNear(mirror, [-7.6, 33.6])!.id).toBe("casablanca");
    expect(townNear(mirror, [-7.99, 31.63])).toBeNull();
    const kept = resultOf(mirror, [-7.63, 33.61]);
    expect(kept).toEqual(resultOf(run, [-7.63, 33.61]));
    expect(kept.model).toBe("okada-swe");
    expect(kept.figures.map((f) => f.key)).toEqual(["arrival_here", "height_here", "first_arrival", "max_height", "towns_watch", "towns_advisory", "source_magnitude", "seafloor_uplift"]);
    expect(kept.figures[0]).toEqual({ key: "arrival_here", value: Math.round(casa.arrivalS! / 60), unit: "min" });
    expect(kept.figures.find((f) => f.key === "source_magnitude")!.value).toBe(8.3);
    expect(kept.exposed).toBeNull();
    expect(kept.zones).toEqual([]);
    const minutes = kept.reached.map((r) => r.minutes ?? 0);
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    expect(kept.reached.every((r) => r.kind === "city" && (r.value ?? 0) >= 0.2)).toBe(true);
    // Un scénario posé loin de la côte : pas de « ici », le reste est le même.
    expect(resultOf(mirror, [-7.99, 31.63]).figures.map((f) => f.key)).not.toContain("arrival_here");
    console.log(`HSF 2 h : ${run.solver.steps} pas en ${Math.round(ms)} ms ; dt ${run.solver.dt.toFixed(2)} s ; soulèvement ${run.uplift.toFixed(1)} m, creux ${run.subsidence.toFixed(1)} m`);
    console.log(run.coast.map((c) => `${c.name} ${c.arrivalS === null ? "—" : Math.round(c.arrivalS / 60) + " min"} ${c.heightM.toFixed(1)} m`).join(" | "));
  }, 180_000);

  it("ne calcule rien pour un séisme à terre ou hors du domaine", async () => {
    const inland = new TsunamiRun(bathy, sourceFromMagnitude([-7.9, 31.1], 6.8, { strikeDeg: 60, dipDeg: 45, rakeDeg: 90, topKm: 5 }), 1800);
    await driveTsunamiRun(inland, () => {}, 1000);
    expect(inland.coast.every((c) => c.heightM < 0.2)).toBe(true);
    const outside = new TsunamiRun(bathy, sourceFromMagnitude([20, 38], 7.5, { strikeDeg: 60, dipDeg: 45, rakeDeg: 90, topKm: 5 }), 1800);
    await driveTsunamiRun(outside, () => {}, 1000);
    expect(outside.wet).toBe(false);
    expect(outside.done).toBe(true);
  });
});
