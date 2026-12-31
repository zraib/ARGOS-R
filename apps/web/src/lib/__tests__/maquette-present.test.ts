import { describe, expect, it } from "vitest";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { shelterNeeds } from "@/lib/entites";
import {
  atHour,
  configOf,
  declutter,
  draftOf,
  hourInMorocco,
  inventory,
  placeFacts,
  planShelter,
  sameSite,
  serviceSpot,
  simulate,
  siteLabels,
  type ShelterConfig,
} from "@/lib/maquette";

// ============================================================================
// Ce que l'écran dit de la maquette (ADR 0038) : l'inventaire répète les
// chiffres de la fiche, l'essai ne touche pas à la fiche, les étiquettes ne se
// recouvrent pas.
// ============================================================================

const camp: ShelterConfig = {
  id: "AB-T",
  nom: "Camp d'essai",
  kind: "tentes",
  building: null,
  tents: 100,
  perTent: 6,
  capacity: 600,
  occupants: 400,
  adults: 200,
  children: 120,
  elderly: 40,
  staff: 9,
  supplies: "low",
  needItems: ["eau", "sanitaires", "eclairage"],
  vehicles: 2,
};
const lycee: ShelterConfig = { ...camp, id: "AB-L", nom: "Lycée", kind: "dur", building: "lycee", tents: null, perTent: null, capacity: 900 };

describe("maquette : lire la fiche", () => {
  it("prend de la fiche ce qui y est, et rien d'autre", () => {
    const fiche = { id: "AB-9", nom: "Ancien abri", capacity: 120, occupants: 30, adults: 0, children: 0, elderly: 0, supplies: "ok" as const, ville: "Asni" };
    const c = configOf(fiche, { staff: 3 });
    expect(c).toMatchObject({ kind: null, building: null, tents: null, needItems: [], staff: 3, vehicles: undefined });
    expect(c).not.toHaveProperty("ville");
    expect(planShelter(c).form).toBe("unknown");
  });
});

describe("maquette : essayer une autre configuration", () => {
  it("part de la fiche : un essai sans changement n'en est pas un", () => {
    for (const c of [camp, lycee]) expect(sameSite(simulate(c, draftOf(c)), c)).toBe(true);
  });

  it("propose assez de tentes pour loger la capacité d'un bâtiment", () => {
    const d = draftOf(lycee);
    expect(d).toMatchObject({ tents: 150, perTent: 6 });
    const essai = simulate(lycee, { ...d, kind: "tentes" });
    expect(essai.capacity).toBe(900);
    expect(sameSite(essai, lycee)).toBe(false);
    expect(planShelter(essai).form).toBe("camp");
  });

  it("fait suivre les âges recensés, et laisse la fiche intacte", () => {
    const avant = structuredClone(camp);
    const essai = simulate(camp, { ...draftOf(camp), occupants: 200 });
    expect([essai.adults, essai.children, essai.elderly]).toEqual([100, 60, 20]);
    expect(simulate({ ...camp, occupants: 0, adults: 0, children: 0, elderly: 0 }, { ...draftOf(camp), occupants: 50 })).toMatchObject({ occupants: 50, adults: 0, children: 0 });
    expect(camp).toEqual(avant);
  });
});

describe("maquette : l'inventaire", () => {
  const rows = new Map(inventory(planShelter(camp)).map((r) => [r.key, r]));

  it("dit les chiffres du volet Situation, et leur source", () => {
    expect(rows.get("tents")).toMatchObject({ full: 100, source: "record" });
    expect(rows.get("places")).toMatchObject({ full: 600, source: "record" });
    expect(rows.get("occupants")).toMatchObject({ full: null, now: 400, source: "record" });
    expect(rows.get("toilets")).toMatchObject({ full: shelterNeeds(600, 0).toilets, now: shelterNeeds(400, 0).toilets, source: "norm" });
    expect(rows.get("water")).toMatchObject({ full: 9, now: 6 });
    expect(rows.get("covered")?.full).toBe(2100);
    expect(rows.get("land")?.full).toBe(27000);
    expect(rows.get("vehicles")?.full).toBe(2);
  });

  it("dit le vrai nombre de tentes d'un camp trop grand pour être dessiné", () => {
    const plan = planShelter({ ...camp, tents: 3000, capacity: 18000 });
    expect(plan.places.length).toBeLessThan(3000);
    expect(inventory(plan)[0]).toMatchObject({ key: "tents", full: 3000, source: "record" });
  });

  it("n'attribue pas à la fiche un nombre de tentes qu'elle ne donne pas", () => {
    expect(inventory(planShelter({ ...camp, tents: null, perTent: null }))[0]).toMatchObject({ key: "tents", source: "layout" });
  });

  it("ne compte pas de terrain pour un bâtiment", () => {
    const keys = inventory(planShelter(lycee)).map((r) => r.key);
    expect(keys).toContain("rooms");
    expect(keys).not.toContain("land");
  });

  it("a un nom pour chaque ligne, chaque service et chaque repère", () => {
    const q = FR_MODULES.maquette as Record<string, string>;
    for (const c of [camp, lycee, { ...lycee, building: "autre" as const }]) {
      const plan = planShelter(c);
      for (const r of inventory(plan)) expect(q[`i_${r.key}`], r.key).toBeTruthy();
      for (const s of plan.services) expect(q[`s_${s.kind}`], s.kind).toBeTruthy();
      for (const p of plan.places) expect(q[`k_${p.kind}`], p.kind).toBeTruthy();
    }
  });
});

describe("maquette : désigner et montrer", () => {
  it("lit une tente : ses places, son îlot, ses distances", () => {
    const plan = planShelter(camp);
    const p = plan.places[0];
    expect(placeFacts(plan, p.code)).toMatchObject({ code: p.code, kind: "tent", group: "A", level: 0, beds: 6, used: p.used, areaM2: Math.round(plan.tentModels[0].areaM2) });
    expect(placeFacts(plan, null)).toBeNull();
    expect(placeFacts(plan, "Z-99")).toBeNull();
  });

  it("sait où regarder pour chaque service dessiné", () => {
    const plan = planShelter(camp);
    for (const kind of new Set(plan.services.map((s) => s.kind))) {
      const spot = serviceSpot(plan, kind)!;
      expect(Math.abs(spot.x)).toBeLessThan(plan.site.w / 2);
      expect(Math.abs(spot.z)).toBeLessThan(plan.site.d / 2);
    }
    expect(serviceSpot(plan, "lighting")).toBeNull();
    expect(serviceSpot(planShelter({ ...camp, vehicles: 0 }), "parking")).toBeNull();
  });

  it("étiquette les ailes et les services, les manques d'abord", () => {
    const plan = planShelter({ ...lycee, needItems: ["eau"] });
    const all = siteLabels(plan, { groups: true, services: true, toilets: true, cut: null });
    expect(all.filter((l) => l.group).map((l) => l.group)).toEqual(plan.groups.map((g) => g.code));
    const water = all.find((l) => l.service === "water")!;
    expect(water.missing).toBe(true);
    expect(water.count).toBe(plan.sizing.taps.full);
    expect(water.weight).toBe(Math.max(...all.map((l) => l.weight)));
    // Le repère d'une aile descend avec la coupe.
    const top = (cut: number | null) => siteLabels(plan, { groups: true, services: false, toilets: false, cut })[0].y;
    expect(top(0)).toBeLessThan(top(null));
  });

  it("ne laisse que les étiquettes qui ne se recouvrent pas", () => {
    const tag = (id: string, x: number, weight: number, shown = true) => ({ id, x, y: 50, w: 60, h: 20, weight, shown });
    expect([...declutter([tag("a", 100, 1), tag("b", 130, 5), tag("c", 300, 1), tag("hors", 500, 9, false)])].sort()).toEqual(["b", "c"]);
  });
});

describe("maquette : l'heure du Maroc", () => {
  it("suit le fuseau du pays, pas celui du poste", () => {
    // Hiver 2025 : GMT+1. Ramadan 2025 : GMT. (Depuis le 20 septembre 2026 : GMT, si la base du poste est à jour.)
    expect(hourInMorocco(new Date("2025-12-28T01:30:00Z"))).toBe(2.5);
    expect(hourInMorocco(new Date("2025-03-10T01:30:00Z"))).toBe(1.5);
    expect(atHour(new Date("2025-12-28T12:00:00Z"), 10.5).toISOString()).toBe("2025-12-28T09:30:00.000Z");
    expect(atHour(new Date("2025-03-10T12:00:00Z"), 10.5).toISOString()).toBe("2025-03-10T10:30:00.000Z");
    // Une heure du matin au Maroc : c'est déjà le lendemain de la date universelle.
    expect(atHour(new Date("2025-12-27T23:30:00Z"), 10).toISOString()).toBe("2025-12-28T09:00:00.000Z");
  });
});
