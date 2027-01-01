// ============================================================================
// IRIS — scénarios de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré. Chaque
// fiche porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce qui en
// reste et garde les scénarios inscrits par les opérateurs.
//
// Ils racontent le travail d'une cellule planification sur un an : un séisme
// rejoué et exploité, un panache sur une zone industrielle, une crue calculée
// mais pas encore conclue, un feu et un tsunami à l'état de brouillon. Les chiffres des
// résultats sont ceux qu'un calcul rendrait — ils nomment leur modèle.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { Scenario, ScenarioEvent, ScenariosState } from "@/modules/simulations/domain/scenarios";

type Seed = Pick<Scenario, "id" | "name" | "hazard" | "place" | "params" | "toll" | "note" | "status"> & {
  /** Le résultat et la leçon sont datés et signés en les semant. */
  result?: Omit<NonNullable<Scenario["result"]>, "at" | "by" | "byName">;
  lesson?: Omit<NonNullable<Scenario["lesson"]>, "at" | "by" | "byName">;
  links?: Scenario["links"];
  daysAgo: number;
  author: [string, string];
};

export function demoScenariosState(now: Date): ScenariosState {
  const days = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60_000).toISOString();
  const planif: [string, string] = ["demo-planif", DEMO_PEOPLE.farPlanification];
  const tech: [string, string] = ["demo-pco-tech", DEMO_PEOPLE.pcoOperations];

  const seeds: Seed[] = [
    {
      id: "SIM-001",
      name: "Séisme du Haut Atlas rejoué",
      hazard: "quake",
      place: { label: "Ighil, Haut Atlas", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.39, 31.06] },
      params: { magnitude: 6.8, depthKm: 18.5, night: true },
      toll: { injured: 2100, urgent: 320, dead: 700, sheltered: 18_000, units: 14 },
      note: "Hypothèse calée sur l'épisode du 8 septembre 2023 : même foyer, même heure de la nuit. Sert de référence aux autres scénarios de montagne.",
      status: "used",
      daysAgo: 96,
      author: planif,
      result: {
        model: "bakun-wentworth",
        exposed: 412_000,
        figures: [
          { key: "intensity_max", value: 8.1, unit: "ems" },
          { key: "provinces_felt", value: 9, unit: "provinces" },
          { key: "radius_vii", value: 42, unit: "km" },
        ],
        reached: [
          { kind: "province", id: "Al Haouz", name: "Al Haouz", minutes: null, value: 8.1, unit: "ems" },
          { kind: "province", id: "Marrakech", name: "Marrakech", minutes: null, value: 6.4, unit: "ems" },
          { kind: "province", id: "Taroudant", name: "Taroudant", minutes: null, value: 6.1, unit: "ems" },
          { kind: "province", id: "Chichaoua", name: "Chichaoua", minutes: null, value: 5.6, unit: "ems" },
        ],
        zones: [],
      },
      lesson: {
        text: "Les vallées au sud d'Ighil restent sans accès routier pendant huit heures : il faut un module héliporté en alerte à Marrakech et deux hôpitaux de campagne prépositionnés. Les places d'abri manquent de 4 000 à l'échelle de la région.",
      },
      links: [{ kind: "plan", id: "PL-014", label: "ORSEC Séisme — Haut Atlas" }],
    },
    {
      id: "SIM-002",
      name: "Fuite d'ammoniac — zone industrielle de Mohammédia",
      hazard: "plume",
      place: { label: "Zone industrielle, Mohammédia", province: "Mohammadia", region: "Casablanca-Settat", ll: [-7.38, 33.69] },
      params: { substanceName: "Ammoniac anhydre", quantityKg: 12_000, release: "continuous", windKmh: 18, windFromDeg: 315 },
      toll: { injured: 260, urgent: 45, dead: 4, sheltered: 3_500, units: 6 },
      note: "Vent de nord-ouest, celui qui pousse vers les quartiers d'habitation. Scénario demandé par la Cellule technique du PC opérationnel.",
      status: "computed",
      daysAgo: 21,
      author: tech,
      result: {
        model: "atp45",
        exposed: 47_500,
        figures: [
          { key: "danger_km", value: 2, unit: "km" },
          { key: "hazard_km", value: 10, unit: "km" },
          { key: "half_angle", value: 30, unit: "deg" },
        ],
        reached: [
          { kind: "city", id: "mohammedia", name: "Mohammédia", minutes: 12, value: 2, unit: "km" },
          { kind: "hospital", id: "H9", name: "Hôpital Mohammed V", minutes: 26, value: 6.4, unit: "km" },
        ],
        zones: [],
      },
    },
    {
      id: "SIM-003",
      name: "Lâcher du barrage Lalla Takerkoust",
      hazard: "flood",
      place: { label: "Barrage Lalla Takerkoust", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.13, 31.36] },
      params: { source: "dam", flow: 900, horizonH: 12 },
      toll: { injured: 120, urgent: 15, dead: 12, sheltered: 6_400, units: 8 },
      note: "Hypothèse de crue de projet, vidange d'urgence après un épisode de pluie intense sur le bassin de l'Ourika.",
      status: "computed",
      daysAgo: 12,
      author: planif,
      result: {
        model: "runoff",
        exposed: 31_000,
        figures: [
          { key: "flooded_km2", value: 18.4, unit: "km2" },
          { key: "max_depth", value: 2.6, unit: "m" },
          { key: "first_reach", value: 95, unit: "min" },
        ],
        reached: [
          { kind: "city", id: "tameslouht", name: "Tameslouht", minutes: 95, value: 1.4, unit: "m" },
          { kind: "shelter", id: "AB-05", name: "Abri Tameslouht", minutes: 140, value: 0.6, unit: "m" },
        ],
        zones: [],
      },
    },
    {
      id: "SIM-004",
      name: "Feu de forêt — Chefchaouen, vent de Chergui",
      hazard: "fire",
      place: { label: "Massif de Talassemtane", province: "Chefchaouen", region: "Tanger-Tétouan-Al Hoceïma", ll: [-5.15, 35.14] },
      params: { fuel: "maquis", windKmh: 45, windFromDeg: 90, tempC: 38, humidityPct: 18, livePct: 70, horizonH: 8 },
      toll: { injured: 30, urgent: 4, dead: 0, sheltered: 900, units: 9 },
      note: "À calculer avant la saison des feux : sert à décider du prépositionnement des moyens aériens.",
      status: "draft",
      daysAgo: 3,
      author: planif,
    },
    {
      id: "SIM-005",
      name: "Tsunami du golfe de Cadix — littoral de Casablanca",
      hazard: "tsunami",
      place: { label: "Corniche et port de Casablanca", province: "Casablanca", region: "Casablanca-Settat", ll: [-7.63, 33.61] },
      params: { fault: "hsf", horizonH: 4 },
      toll: { injured: 1200, urgent: 150, dead: 80, sheltered: 25_000, units: 12 },
      note: "Rupture de la faille du Fer à cheval, l'une des sources candidates du séisme de 1755. À calculer sur la carte : l'heure d'arrivée dit le délai d'évacuation du front de mer.",
      status: "draft",
      daysAgo: 1,
      author: planif,
    },
  ];

  const scenarios = seeds.map((seed): Scenario => {
    const at = days(seed.daysAgo);
    const [by, byName] = seed.author;
    const history: ScenarioEvent[] = [{ kind: "created", at, by, byName, status: "draft" }];
    const result = seed.result
      ? { ...seed.result, at: days(Math.max(0, seed.daysAgo - 1)), by, byName }
      : null;
    if (result) history.push({ kind: "computed", at: result.at, by, byName, model: result.model, status: "computed" });
    const lesson = seed.lesson ? { ...seed.lesson, at: days(Math.max(0, seed.daysAgo - 3)), by, byName } : null;
    if (lesson) history.push({ kind: "lesson", at: lesson.at, by, byName, status: "used" });
    for (const link of seed.links ?? []) history.push({ kind: "linked", at: lesson?.at ?? at, by, byName, link });
    return {
      id: seed.id,
      name: seed.name,
      hazard: seed.hazard,
      place: seed.place,
      params: seed.params,
      toll: seed.toll,
      note: seed.note,
      status: seed.status,
      result,
      lesson,
      links: seed.links ?? [],
      createdAt: at,
      createdBy: by,
      createdByName: byName,
      updatedAt: history[history.length - 1].at,
      history,
      seeded: true,
    };
  });

  return { scenarios, seq: 5 };
}

/** Retire les scénarios de démonstration ; rend le nombre de fiches retirées. */
export function withoutDemo(state: ScenariosState): { state: ScenariosState; removed: number } {
  const scenarios = state.scenarios.filter((s) => s.seeded !== true);
  return { state: { ...state, scenarios }, removed: state.scenarios.length - scenarios.length };
}
