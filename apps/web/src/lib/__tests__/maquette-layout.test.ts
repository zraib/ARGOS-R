import { describe, expect, it } from "vitest";
import { shelterNeeds } from "@/lib/entites";
import {
  LAYOUT_LIMITS,
  PART_PARAMS,
  addPart,
  asKind,
  checkLayout,
  clearTrees,
  commit,
  configOf,
  draftOf,
  drawBeds,
  drawPlan,
  duplicateParts,
  emptyLayout,
  fitSite,
  gapBetween,
  historyOf,
  inventory,
  isBlocking,
  layoutOf,
  layoutTotals,
  partRect,
  placeAt,
  moveParts,
  newPart,
  offered,
  planShelter,
  redo,
  removeParts,
  rotateParts,
  setPartParam,
  simulate,
  siteLabels,
  snapMove,
  stretchPart,
  toSite,
  undo,
  withLayout,
  type LayoutDraft,
  type PartType,
  type ShelterConfig,
} from "@/lib/maquette";
import { LAYOUT_LIMITS as SERVER_LIMITS, PART_PARAMS as SERVER_PARAMS, SHELTER_PARTS, layoutTypology, readLayout } from "../../../../api/src/modules/domain/shelter.layout";

// ============================================================================
// Le plan composé d'un abri (ADR 0054) : une implantation type se transforme en
// composants sans rien perdre ni rien faire se chevaucher ; les composants
// redeviennent un site ; le poste et le serveur comptent les mêmes places.
// ============================================================================

const fiche = (over: Partial<ShelterConfig>): ShelterConfig => ({
  id: "AB-T",
  nom: "Abri d'essai",
  kind: "dur",
  building: "ecole",
  tents: null,
  perTent: null,
  capacity: 300,
  occupants: 180,
  adults: 90,
  children: 60,
  elderly: 20,
  staff: 8,
  supplies: "ok",
  needItems: [],
  vehicles: 3,
  layout: null,
  ...over,
});
const hybrid = (building: ShelterConfig["building"], hardCapacity: number, tents: number, perTent: number, over: Partial<ShelterConfig> = {}) =>
  fiche({ kind: "hybride", building, hardCapacity, tents, perTent, capacity: hardCapacity + tents * perTent, occupants: Math.floor((hardCapacity + tents * perTent) * 0.8), ...over });

const CASES: [string, ShelterConfig][] = [
  ...([[1, 5], [7, 6], [20, 6], [100, 5], [160, 6], [6, 50], [30, 20]] as const).map(([t, p]): [string, ShelterConfig] => [`camp ${t} × ${p}`, fiche({ kind: "tentes", building: null, tents: t, perTent: p, capacity: t * p, occupants: t * p })]),
  ...(["dedie", "ecole", "lycee", "autre"] as const).flatMap((building) => [40, 450, 1500].map((capacity): [string, ShelterConfig] => [`${building} ${capacity}`, fiche({ building, capacity })])),
  ["stade 600", fiche({ nom: "Stade municipal", building: "autre", capacity: 600 })],
  ["hybride école", hybrid("ecole", 300, 30, 5)],
  ["hybride petit", hybrid("ecole", 60, 2, 6)],
  ["hybride grand camp", hybrid("ecole", 100, 160, 6)],
  ["hybride foyer", hybrid("dedie", 240, 40, 6)],
  ["hybride stade", hybrid("autre", 360, 40, 6, { nom: "Stade municipal" })],
  ["hybride deux grandes tentes", hybrid("college", 500, 2, 50)],
];

describe.each(CASES)("d'une implantation type à des composants : %s", (_name, c) => {
  const plan = planShelter(c);
  const layout = layoutOf(plan) as LayoutDraft;
  const composed = planShelter({ ...c, layout });

  it("garde les places, les tentes, les latrines et l'eau", () => {
    const t = layoutTotals(layout.parts);
    expect(t.beds).toBe(c.capacity);
    expect(t.kind).toBe(c.kind);
    expect(t.tents).toBe(c.tents ?? 0);
    expect(t.toilets).toBe(shelterNeeds(c.capacity, 0).toilets);
    const taps = (p: typeof plan) => p.services.filter((s) => s.kind === "water" && s.tankM3 === undefined).length;
    expect(taps(composed)).toBe(taps(plan));
    expect(composed.places).toHaveLength(plan.places.length);
    expect(composed.form).toBe(plan.form);
    expect(composed.wings).toHaveLength(plan.wings.length);
    expect(composed.halls).toHaveLength(plan.halls.length);
  });

  it("remet chaque tente, chaque salle et chaque service où il était", () => {
    const near = (a: { x: number; z: number }[], b: { x: number; z: number }[]) => {
      for (const p of a) expect(Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.z - q.z)))).toBeLessThan(0.16);
    };
    // Une grande salle à moitié pleine se resserre autour du même centre : ses box suivent.
    near(plan.places.filter((p) => p.kind !== "bay"), composed.places);
    near(plan.halls, composed.halls);
    near(plan.services, composed.services);
    near(plan.masts, composed.masts);
    if (plan.pitch) near([plan.pitch], [composed.pitch!]);
    expect(new Set(composed.places.map((p) => p.code)).size).toBe(composed.places.length);
  });

  it("part d'un plan qui s'enregistre : rien ne se chevauche, rien ne dépasse", () => {
    expect(checkLayout(layout).filter(isBlocking)).toEqual([]);
    expect(checkLayout(layout).filter((i) => i.kind === "far_toilet")).toEqual([]);
  });

  it("est accepté par le serveur, qui lit le même type et la même capacité", () => {
    const read = readLayout(layout);
    expect(read).toMatchObject({ ok: true });
    if (!read.ok) return;
    expect(read.value.parts).toEqual(layout.parts);
    const t = layoutTotals(layout.parts);
    expect(layoutTypology(read.value.parts)).toMatchObject({ kind: t.kind, capacity: t.beds, hardCapacity: t.hardBeds, tents: t.tents });
  });
});

describe("abri hybride : l'implantation type", () => {
  it.each(CASES.filter(([n]) => n.startsWith("hybride")))("loge chacun, une seule fois, avec les latrines du repère : %s", (_n, c) => {
    const plan = planShelter(c);
    expect(plan.form).toBe("hybrid");
    expect(plan.places.filter((p) => p.kind === "tent")).toHaveLength(c.tents!);
    expect(plan.places.filter((p) => p.kind !== "tent").reduce((s, p) => s + p.beds, 0)).toBe(c.hardCapacity);
    expect(plan.places.reduce((s, p) => s + p.used, 0)).toBe(c.occupants);
    expect(plan.services.filter((s) => s.kind === "toilets").reduce((s, u) => s + u.count, 0)).toBe(shelterNeeds(c.capacity, 0).toilets);
    expect(new Set(plan.places.map((p) => p.code)).size).toBe(plan.places.length);
    expect(plan.services.filter((s) => s.kind === "reception")).toHaveLength(1);
    const rows = inventory(plan).map((r) => r.key);
    expect(rows).toContain("tents");
    expect(rows).toContain(c.building === "autre" ? "bays" : "rooms");
  });
});

describe("le poste et le serveur parlent des mêmes composants", () => {
  it("mêmes composants, mêmes réglages, mêmes limites", () => {
    expect(Object.keys(PART_PARAMS)).toEqual([...SHELTER_PARTS]);
    expect(PART_PARAMS).toEqual(SERVER_PARAMS);
    expect(LAYOUT_LIMITS).toEqual(SERVER_LIMITS);
  });

  it("un composant neuf, quel qu'il soit, trouve sa place et passe", () => {
    let layout = { ...emptyLayout(), w: 200, d: 160 };
    for (const type of SHELTER_PARTS as readonly PartType[]) layout = addPart(layout, type, { x: 0, z: 0 }, true)!.layout;
    expect(layout.parts).toHaveLength(SHELTER_PARTS.length + 1);
    expect(checkLayout(layout).filter(isBlocking)).toEqual([]);
    expect(readLayout(layout)).toMatchObject({ ok: true });
  });
});

describe("composer : les contrôles", () => {
  const site = (...parts: LayoutDraft["parts"]): LayoutDraft => ({ w: 100, d: 80, gateX: 0, parts });
  const kinds = (l: LayoutDraft) => checkLayout(l).map((i) => i.kind);

  it("voit deux composants au même endroit, même de biais", () => {
    const school = newPart("wing", "a");
    expect(kinds(site(school, newPart("store", "b", { x: 8, z: 3 }), newPart("toilets", "t", { z: -20 })))).toEqual(["overlap"]);
    // Une allée passe entre deux rangs de tentes : un mât y tient, pas dans une tente.
    const camp = newPart("tents", "c", { count: 8 });
    const cabins = newPart("toilets", "t", { z: -20 });
    expect(kinds(site(camp, cabins, newPart("mast", "m")))).toEqual([]);
    expect(kinds(site(camp, cabins, newPart("mast", "m", { x: 3, z: 5.5 })))).toEqual(["overlap"]);
    expect(gapBetween({ x: 0, z: 0, w: 10, d: 2 }, { x: 0, z: 5, w: 10, d: 2, rot: Math.PI / 4 })).toBeLessThan(0);
    expect(gapBetween({ x: 0, z: 0, w: 10, d: 2 }, { x: 0, z: 7, w: 10, d: 2, rot: Math.PI / 4 })).toBeGreaterThan(0);
  });

  it("voit ce qui sort du terrain, une latrine trop loin, deux camps trop serrés, une salle bondée", () => {
    expect(kinds(site(newPart("kitchen", "k", { x: 48 })))).toEqual(["outside"]);
    expect(checkLayout(site(newPart("tents", "a", { x: 30, z: 25, count: 4 }), newPart("toilets", "t", { x: -40, z: -30 }))).map((i) => i.kind)).toEqual(["far_toilet"]);
    expect(checkLayout(site(newPart("tents", "a", { count: 4 })))).toEqual([{ kind: "far_toilet", ids: ["a"], m: null }]);
    const row = { count: 2, rows: 1 };
    expect(checkLayout(site(newPart("tents", "a", row), newPart("tents", "b", { ...row, z: 6.3 }), newPart("toilets", "t", { z: -20 })))).toEqual([{ kind: "tent_gap", ids: ["a", "b"], m: expect.closeTo(1, 0) }]);
    expect(checkLayout(site(newPart("wing", "a", { beds: 200 }), newPart("toilets", "t", { z: -20 })))).toEqual([{ kind: "crowded", ids: ["a"], m2: 1.4 }]);
  });
});

describe("composer : les gestes", () => {
  const base: LayoutDraft = { w: 100, d: 80, gateX: 0, parts: [newPart("wing", "p1", { z: -20 }), newPart("tents", "p2", { z: 10 })] };
  const one = new Set(["p2"]);

  it("déplace, tourne et retire sans toucher au plan d'avant", () => {
    const moved = moveParts(base, one, 5.04, -2);
    expect(moved.parts[1]).toMatchObject({ x: 5, z: 8 });
    expect(base.parts[1]).toMatchObject({ x: 0, z: 10 });
    expect(moveParts(base, one, 500, 0).parts[1].x).toBe(50);
    expect(rotateParts(base, one, -90).parts[1].rot).toBe(270);
    // Deux composants tournent ensemble, autour de leur milieu.
    const both = rotateParts(base, new Set(["p1", "p2"]), 90).parts;
    expect(both[0]).toMatchObject({ x: -15, z: -5, rot: 90 });
    expect(both[1]).toMatchObject({ x: 15, z: -5, rot: 90 });
    expect(removeParts(base, one).parts.map((p) => p.id)).toEqual(["p1"]);
  });

  it("copie à côté, sans recouvrir", () => {
    const copy = duplicateParts(base, one)!;
    expect(copy.ids).toEqual(["p3"]);
    expect(checkLayout(copy.layout).filter(isBlocking)).toEqual([]);
  });

  it("garde le repère de places quand on agrandit, et le nombre saisi quand on l'a changé", () => {
    expect(setPartParam(base, "p1", "rooms", 8).parts[0].beds).toBe(128);
    const tight = setPartParam(base, "p1", "beds", 60);
    expect(setPartParam(tight, "p1", "rooms", 8).parts[0].beds).toBe(60);
    expect(setPartParam(base, "p2", "count", 900).parts[1].count).toBe(60);
    const water = { ...base, parts: [newPart("water", "w", { tanks: 0, taps: 1 })] };
    expect(setPartParam(water, "w", "taps", 0)).toEqual(water);
  });

  it("annule et refait", () => {
    const a = historyOf(base);
    const b = commit(a, moveParts(base, one, 5, 0));
    expect(undo(b).now).toBe(base);
    expect(redo(undo(b)).now).toBe(b.now);
    expect(commit(undo(b), removeParts(base, one)).future).toEqual([]);
    expect(commit(b, b.now)).toBe(b);
  });

  it("ajuste le terrain à ce qui est posé", () => {
    const fit = fitSite({ ...base, w: 300, d: 300 });
    expect(fit.w).toBeLessThan(80);
    expect(checkLayout(fit).filter(isBlocking)).toEqual([]);
  });

  it("s'aligne sur un voisin avant la grille", () => {
    const me = { x0: 0, x1: 10, z0: 0, z1: 4 };
    const other = { x0: 20, x1: 30, z0: 10.3, z1: 20 };
    const s = snapMove(me, [other], 19.7, 5.1, 1, 0.5);
    expect(s.dx).toBeCloseTo(20);
    expect(s.guides.map((g) => g.axis)).toEqual(["x"]);
    expect(s.dz).toBe(5);
    expect(snapMove(me, [], 3.3, 0.2, 0, 0.5)).toMatchObject({ dx: 3.3, dz: 0.2, guides: [] });
  });
});

describe("composer : faire de la place", () => {
  it("un terrain plein s'élargit à l'est, sans rien déplacer sur place", () => {
    const full: LayoutDraft = { w: 60, d: 40, gateX: 5, parts: [newPart("hall", "h", { x: -8 })] };
    const made = addPart(full, "tents", { x: 0, z: 0 }, true)!;
    expect(made.layout.w).toBeGreaterThan(60);
    const back = (made.layout.w - 60) / 2;
    expect(made.layout.parts[0].x).toBeCloseTo(-8 - back, 1);
    expect(made.layout.gateX).toBeCloseTo(5 - back, 1);
    expect(checkLayout(made.layout).filter(isBlocking)).toEqual([]);
  });

  it("un arbre cède la place à ce qu'on pose dessus, jamais l'inverse", () => {
    const wood: LayoutDraft = { w: 100, d: 60, gateX: 0, parts: [newPart("tree", "a", { x: 2, z: 6 }), newPart("tree", "b", { x: 40, z: 20 }), newPart("tents", "t")] };
    expect(clearTrees(wood, new Set(["t"])).parts.map((p) => p.id)).toEqual(["b", "t"]);
    expect(clearTrees(wood, new Set(["a"]))).toBe(wood);
  });
});

describe("composer : tirer une poignée", () => {
  const site: LayoutDraft = {
    w: 200,
    d: 120,
    gateX: 0,
    parts: [newPart("road", "v", { x: -40, w: 30 }), newPart("tents", "t", { x: 40, z: -20, rot: 90, count: 8 }), newPart("wing", "b", { x: 10, z: 30, rot: 30, rooms: 4 }), newPart("tree", "a", { x: 80 })],
  };
  const end = (l: LayoutDraft, id: string, side: number) => {
    const r = partRect(l.parts.find((p) => p.id === id)!);
    return toSite(r, (side * r.w) / 2, 0);
  };

  it.each(["v", "t", "b"])("allonge un bout, l'autre ne bouge pas : %s", (id) => {
    for (const side of [1, -1] as const) {
      const before = partRect(site.parts.find((p) => p.id === id)!);
      const next = stretchPart(site, id, side, before.w * 2);
      const [a, b] = [end(site, id, -side), end(next, id, -side)];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.15);
      expect(partRect(next.parts.find((p) => p.id === id)!).w).toBeGreaterThan(before.w * 1.5);
    }
  });

  it("ne fait rien d'un composant qui ne s'allonge pas", () => {
    expect(stretchPart(site, "a", 1, 40)).toBe(site);
  });
});

describe("le plan 2D dessine ce que la maquette montre", () => {
  it("un hybride : la toile, les murs, l'eau, les voies ; un camp : pas de mur", () => {
    const mixed = drawPlan(planShelter(fiche({ kind: "hybride", building: "ecole", hardCapacity: 200, tents: 20, perTent: 6, capacity: 320 })));
    expect(["tent", "wall", "cabin", "tank", "common"].filter((k) => !mixed[k as keyof typeof mixed])).toEqual([]);
    const camp = drawPlan(planShelter(fiche({ kind: "tentes", tents: 20, perTent: 6, capacity: 120 })));
    expect(camp.tent).toBeTruthy();
    expect(camp.wall).toBeFalsy();
    expect(JSON.stringify(mixed)).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("compte ce qui est posé, et nomme chaque point d'eau à sa place", () => {
    const layout: LayoutDraft = { w: 160, d: 60, gateX: 0, parts: [newPart("tents", "t"), newPart("water", "w1", { x: -60, z: 20, taps: 3 }), newPart("water", "w2", { x: 60, z: 20, taps: 2 }), newPart("toilets", "l", { x: 40, z: -20, count: 6 })] };
    const plan = planShelter(withLayout(fiche({}), layout));
    expect(offered(plan)).toMatchObject({ toilets: 6, taps: 5 });
    expect(plan.services.some((s) => s.now !== undefined)).toBe(false);
    expect(offered(planShelter(fiche({})))).toBeNull();
    const water = siteLabels(plan, { groups: false, services: true, toilets: false, cut: null }).filter((l) => l.service === "water");
    expect(water.map((l) => Math.round(l.x / 10) * 10).sort((a, b) => a - b)).toEqual([-60, 60]);
    expect(new Set(water.map((l) => l.id)).size).toBe(2);
  });

  it("un lit par place montrée, une tente ou une salle sous le pointeur", () => {
    const plan = planShelter(fiche({ kind: "tentes", building: null, tents: 4, perTent: 5, capacity: 20, occupants: 7 }));
    const beds = drawBeds(plan);
    expect(((beds.bed ?? "").match(/M/g) ?? []).length + ((beds.taken ?? "").match(/M/g) ?? []).length).toBeGreaterThanOrEqual(20);
    const first = plan.places[0];
    expect(placeAt(plan, first.x, first.z, 0)?.code).toBe(first.code);
    expect(placeAt(plan, 9999, 0, 0)).toBeNull();
  });
});

describe("essayer un autre type sans l'enregistrer", () => {
  const record = configOf(fiche({ kind: "dur", building: "ecole", capacity: 300 }), { staff: 10 });

  it("un hybride garde le bâtiment et y ajoute moitié plus sous tente", () => {
    const tried = simulate(record, asKind(record, draftOf(record), "hybride"));
    expect(tried).toMatchObject({ kind: "hybride", hardCapacity: 300, tents: 25, perTent: 6, capacity: 450 });
  });

  it("un plan composé tient tant qu'on ne touche qu'aux personnes", () => {
    const layout = layoutOf(planShelter(record)) as LayoutDraft;
    const composed = withLayout(record, layout);
    expect(simulate(composed, { ...draftOf(composed), occupants: 12 }).layout).toBeTruthy();
    expect(simulate(composed, asKind(composed, draftOf(composed), "tentes")).layout).toBeNull();
  });
});
