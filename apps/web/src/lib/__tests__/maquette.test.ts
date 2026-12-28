import { describe, expect, it } from "vitest";
import { shelterNeeds } from "@/lib/entites";
import {
  DRAW_LIMITS,
  SITE_NORMS,
  atHour,
  HALL_LOBBY,
  daylight,
  extent,
  nearestServices,
  placeBeds,
  planShelter,
  siteForm,
  sunPosition,
  tentModel,
  type Rect,
  type ShelterConfig,
  type SitePlan,
} from "@/lib/maquette";
import { bands, letters, split } from "@/lib/maquette/geometry";

// ============================================================================
// La maquette d'un abri (ADR 0038) : le plan de site suit la fiche, tombe
// juste sur ses chiffres, et rien ne s'y chevauche — quelle que soit la
// capacité saisie.
// ============================================================================

const fiche = (p: Partial<ShelterConfig>): ShelterConfig => ({
  id: "AB-T",
  nom: "Abri d'essai",
  kind: "dur",
  building: "autre",
  capacity: 300,
  occupants: 180,
  adults: 90,
  children: 60,
  elderly: 20,
  staff: 10,
  supplies: "ok",
  needItems: [],
  ...p,
});
const camp = (tents: number, perTent: number, p: Partial<ShelterConfig> = {}) =>
  fiche({ kind: "tentes", building: null, tents, perTent, capacity: tents * perTent, ...p });

const CASES: [string, ShelterConfig][] = [
  ...[
    [1, 1],
    [1, 5],
    [3, 6],
    [16, 5],
    [20, 6],
    [33, 8],
    [40, 10],
    [100, 5],
    [12, 50],
    [6, 100],
    [400, 6],
    [900, 5],
  ].map(([t, p]): [string, ShelterConfig] => [`camp ${t} × ${p}`, camp(t, p, { vehicles: 4 })]),
  ...(["dedie", "ecole", "college", "lycee", "autre"] as const).flatMap((building) =>
    [1, 40, 120, 250, 450, 800, 1500, 4000].map((capacity): [string, ShelterConfig] => [`${building} ${capacity}`, fiche({ building, capacity, occupants: Math.floor(capacity * 0.7), vehicles: 3 })]),
  ),
  ["stade 600", fiche({ nom: "Stade municipal", capacity: 600 })],
  ["type inconnu", fiche({ kind: null, building: null, capacity: 200 })],
];

/** Deux rectangles (axes tournés de quarts de tour) se recouvrent-ils de plus de `slack` mètre ? */
const overlap = (a: Rect, b: Rect, slack = 0.05) => {
  const [ea, eb] = [extent(a), extent(b)];
  return Math.abs(a.x - b.x) < (ea.w + eb.w) / 2 - slack && Math.abs(a.z - b.z) < (ea.d + eb.d) / 2 - slack;
};

function clash(plan: SitePlan): string | null {
  const solids: [string, Rect][] = [
    ...(plan.form === "camp" ? plan.places.map((p): [string, Rect] => [p.code, p]) : []),
    ...plan.wings.map((w, i): [string, Rect] => [`aile ${i}`, w]),
    ...plan.halls.map((h, i): [string, Rect] => [`salle ${i}`, { ...h, z: h.z + HALL_LOBBY / 2, d: h.d + HALL_LOBBY }]),
    ...plan.services.map((s, i): [string, Rect] => [`${s.kind} ${i}`, s]),
    ...(plan.pitch ? [["terrain", plan.pitch] as [string, Rect]] : []),
  ];
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) if (overlap(solids[i][1], solids[j][1])) return `${solids[i][0]} / ${solids[j][0]}`;
  return null;
}

describe.each(CASES)("plan de site : %s", (_name, c) => {
  const plan = planShelter(c);

  it("loge exactement la capacité, et autant d'hébergés que la fiche", () => {
    expect(plan.places.reduce((s, p) => s + p.beds, 0)).toBe(c.capacity);
    expect(plan.places.reduce((s, p) => s + p.used, 0)).toBe(Math.min(c.occupants, c.capacity));
    expect(plan.groups.reduce((s, g) => s + g.beds, 0)).toBe(c.capacity);
    expect(new Set(plan.places.map((p) => p.code)).size).toBe(plan.places.length);
  });

  it("dessine les latrines et les robinets du volet Situation", () => {
    const cabins = plan.services.filter((s) => s.kind === "toilets");
    expect(cabins.reduce((s, u) => s + u.count, 0)).toBe(shelterNeeds(c.capacity, 0).toilets);
    expect(cabins.reduce((s, u) => s + (u.now ?? 0), 0)).toBe(Math.min(shelterNeeds(c.occupants, 0).toilets, shelterNeeds(c.capacity, 0).toilets));
    expect(plan.services.filter((s) => s.kind === "water" && s.tankM3 === undefined)).toHaveLength(Math.min(24, Math.ceil(c.capacity / 250)));
  });

  it("ne fait rien se chevaucher et tient dans l'enceinte", () => {
    expect(clash(plan)).toBeNull();
    for (const r of [...plan.places, ...plan.services, ...plan.wings, ...plan.halls]) {
      const e = extent(r);
      expect(Math.abs(r.x) + e.w / 2).toBeLessThanOrEqual(plan.site.w / 2 + 0.05);
      expect(Math.abs(r.z) + e.d / 2).toBeLessThanOrEqual(plan.site.d / 2 + 0.05);
    }
    // Personne ne marche dans une tente qui n'est pas la sienne, ni hors de l'enceinte.
    for (const f of plan.figures) {
      expect(Math.abs(f.x)).toBeLessThanOrEqual(plan.site.w / 2);
      expect(Math.abs(f.z)).toBeLessThanOrEqual(plan.site.d / 2);
    }
  });

  it("garde le plafond de silhouettes et une latrine à portée", () => {
    expect(plan.figures.length).toBeLessThanOrEqual(DRAW_LIMITS.figures + 5);
    for (const p of plan.places) {
      const near = nearestServices(plan, p.code);
      expect(near.toiletM).toBeLessThanOrEqual(SITE_NORMS.toiletMaxM);
      expect(near.tapM).toBeLessThanOrEqual(SITE_NORMS.tapMaxM);
    }
  });

  it("donne toujours le même plan pour la même fiche", () => {
    expect(planShelter(c)).toEqual(plan);
  });
});

describe("maquette : ce que la fiche commande", () => {
  it("reconnaît la forme du site", () => {
    expect(siteForm({ kind: "tentes" })).toBe("camp");
    expect(siteForm({ kind: "dur", building: "ecole" })).toBe("school");
    expect(siteForm({ kind: "dur", building: "dedie" })).toBe("residence");
    expect(siteForm({ kind: "dur", building: "autre" })).toBe("hall");
    expect(siteForm({ kind: "dur" })).toBe("hall");
    expect(siteForm({ kind: null })).toBe("unknown");
  });

  it("taille la tente sur les personnes qu'elle loge", () => {
    expect(tentModel(5)).toMatchObject({ form: "family", w: 4, d: 4.4 });
    expect(tentModel(12).form).toBe("collective");
    expect(tentModel(60).form).toBe("marquee");
    for (const p of [1, 4, 6, 8, 12, 20, 30, 60, 100]) expect(tentModel(p).areaM2).toBeGreaterThanOrEqual(p * 3.4);
  });

  it("monte les étages avec la capacité", () => {
    const levels = (building: ShelterConfig["building"], capacity: number) => planShelter(fiche({ building, capacity })).levels;
    expect(levels("ecole", 200)).toBe(1);
    expect(levels("ecole", 450)).toBe(2);
    expect(levels("lycee", 900)).toBe(3);
    expect(levels("autre", 900)).toBe(1);
  });

  it("n'ajoute un terrain de sport qu'à un établissement sportif", () => {
    expect(planShelter(fiche({ nom: "Stade municipal Tahannaout" })).pitch).not.toBeNull();
    expect(planShelter(fiche({ nom: "Centre communal Ouirgane" })).pitch).toBeNull();
  });

  it("rattache chaque besoin déclaré au service qui manque", () => {
    const plan = planShelter(fiche({ needItems: ["eau", "sanitaires", "couvertures", "chauffage"] }));
    expect(plan.missing).toEqual({ water: ["eau"], toilets: ["sanitaires"], store: ["couvertures", "chauffage"] });
  });

  it("dit les hébergés sans place et ne dépasse pas ce qu'elle peut dessiner", () => {
    expect(planShelter(fiche({ capacity: 100, occupants: 130 })).overflow).toBe(30);
    const huge = planShelter(camp(10_000, 6, { occupants: 30_000 }));
    expect(huge.places).toHaveLength(DRAW_LIMITS.tents);
    expect(huge.capacity).toBe(60_000);
    // La moitié du camp est occupée : la moitié des places dessinées l'est aussi.
    expect(huge.places.reduce((s, p) => s + p.used, 0)).toBe(huge.drawnBeds / 2);
    expect(huge.perFigure).toBeGreaterThan(1);
  });

  it("dessine les véhicules du parc quand on les connaît", () => {
    expect(planShelter(fiche({ vehicles: 3 })).services.find((s) => s.kind === "parking")?.count).toBe(3);
    expect(planShelter(fiche({})).services.some((s) => s.kind === "parking")).toBe(false);
  });
});

describe("maquette : outils", () => {
  it("nomme, partage et espace", () => {
    expect([0, 25, 26, 27].map(letters)).toEqual(["A", "Z", "AA", "AB"]);
    expect(split(10, 4)).toEqual([3, 3, 2, 2]);
    expect(bands(3, 10, 2)).toEqual({ centres: [5, 17, 29], length: 34 });
    // Au-delà de 300 m d'un tenant, un coupe-feu de 30 m.
    expect(bands(7, 50, 5).length).toBe(7 * 50 + 5 * 5 + 30);
  });

  it("range les lits dans la pièce, sans qu'ils se recouvrent", () => {
    for (const [kind, w, d, n] of [
      ["tent", 4, 4.4, 5],
      ["tent", 4, 7, 8],
      ["tent", 6, 14, 24],
      ["tent", 10, 35, 100],
      ["room", 8, 7, 16],
      ["room", 6.2, 6.8, 12],
      ["bay", 5.6, 5, 8],
    ] as const) {
      const beds = placeBeds({ kind, w, d, beds: n }).map((b) => ({ x: b.x, z: b.z, w: b.length, d: 0.78, rot: b.turn }));
      const name = `${kind} ${w} × ${d}`;
      expect(beds, name).toHaveLength(n);
      for (const b of beds) {
        expect(Math.abs(b.x) + extent(b).w / 2, name).toBeLessThanOrEqual(w / 2);
        expect(Math.abs(b.z) + extent(b).d / 2, name).toBeLessThanOrEqual(d / 2);
      }
      for (let i = 0; i < beds.length; i++) for (let j = i + 1; j < beds.length; j++) expect(overlap(beds[i], beds[j]), `${name} : lits ${i} et ${j}`).toBe(false);
    }
  });

  it("place le soleil : au sud à midi solaire, bas en décembre, haut en juin", () => {
    const amizmiz = [-8.23, 31.22] as const;
    // Des dates de 2025 : l'heure légale (GMT+1) y est la même dans toutes les bases de fuseaux.
    const noon = (day: string) => sunPosition(atHour(new Date(day), 13.55), amizmiz);
    const deg = (r: number) => (r * 180) / Math.PI;
    expect(deg(noon("2025-12-21T00:00:00Z").altitude)).toBeCloseTo(90 - 31.22 - 23.44, 0);
    expect(deg(noon("2025-06-21T00:00:00Z").altitude)).toBeCloseTo(90 - 31.22 + 23.44, 0);
    expect(Math.abs(deg(noon("2025-12-21T00:00:00Z").azimuth) - 180)).toBeLessThan(3);
    expect(sunPosition(atHour(new Date("2025-12-21T00:00:00Z"), 1), amizmiz).altitude).toBeLessThan(0);
    const day = daylight(new Date("2025-12-28T00:00:00Z"), amizmiz)!;
    expect(day.rise).toBeGreaterThan(8.2);
    expect(day.rise).toBeLessThan(8.8);
    expect(day.set).toBeGreaterThan(18.2);
    expect(day.set).toBeLessThan(18.8);
  });
});
