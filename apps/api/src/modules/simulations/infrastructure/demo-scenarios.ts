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
import { SUBSTANCES } from "@/modules/nrbc/infrastructure/substances.data";
import { ergZones } from "@/modules/nrbc/plume/plume.engine";
import type { Scenario, ScenarioEvent, ScenariosState } from "@/modules/simulations/domain/scenarios";

type Seed = Pick<Scenario, "id" | "name" | "hazard" | "place" | "params" | "toll" | "note" | "status"> & {
  /** Le résultat et la leçon sont datés et signés en les semant. */
  result?: Omit<NonNullable<Scenario["result"]>, "at" | "by" | "byName">;
  lesson?: Omit<NonNullable<Scenario["lesson"]>, "at" | "by" | "byName">;
  links?: Scenario["links"];
  daysAgo: number;
  author: [string, string];
};

/** L'épicentre du séisme du 8 septembre 2023, tel que l'USGS l'a publié. */
const HAOUZ: [number, number] = [-8.407, 31.073];

/** Le rejet supposé de Mohammédia : un kilomètre au nord-ouest du centre, que le vent de nord-ouest met sous le nuage. */
const MOHAMMEDIA: [number, number] = [-7.388, 33.697];

/** Un sommet tel que le registre le garde : au mètre près, cinq décimales. */
const kept = (p: [number, number]): [number, number] => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];

/** L'ammoniac anhydre, grand déversement : la ligne de la table de l'ERG 2024 que le catalogue porte. */
const AMMONIA = SUBSTANCES.find((x) => x.id === "ammonia")!.large!;

/** Le cercle à `km` d'un point, sur la sphère : le contour d'une zone d'égale intensité, tel que le simulateur l'enregistre. */
function ringAround(center: [number, number], km: number, steps = 64): [number, number][] {
  const rad = Math.PI / 180;
  const d = km / 6371;
  const lat1 = center[1] * rad;
  const ring: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * 2 * Math.PI;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(t));
    const lng2 = center[0] * rad + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    ring.push([Math.round((lng2 / rad) * 1e5) / 1e5, Math.round((lat2 / rad) * 1e5) / 1e5]);
  }
  ring.push(ring[0]);
  return ring;
}

export function demoScenariosState(now: Date): ScenariosState {
  const days = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60_000).toISOString();
  const planif: [string, string] = ["demo-planif", DEMO_PEOPLE.farPlanification];
  const tech: [string, string] = ["demo-pco-tech", DEMO_PEOPLE.pcoOperations];

  const seeds: Seed[] = [
    {
      id: "SIM-001",
      name: "Séisme du Haut Atlas rejoué",
      hazard: "quake",
      place: { label: "Ighil, Haut Atlas", province: "Al Haouz", region: "Marrakech-Safi", ll: HAOUZ },
      params: { magnitude: 6.8, depthKm: 19, night: true },
      toll: { injured: 2100, urgent: 320, dead: 700, sheltered: 18_000, units: 14 },
      note: "Hypothèse calée sur le séisme du 8 septembre 2023 tel que l'USGS l'a publié : même épicentre, même profondeur, même heure de la nuit. Sert de référence aux autres scénarios de montagne.",
      status: "used",
      daysAgo: 96,
      author: planif,
      // Ce résultat est celui du modèle pour cette hypothèse (ADR 0104) : aucun chiffre n'est posé à la main.
      // L'équation donne VII à l'épicentre, là où le séisme de 2023 a atteint IX : c'est sa limite près de la faille (ADR 0104).
      // La population est celle des communes au recensement de 2024, comptée au degré de chacune (ADR 0106) :
      // 3,04 millions d'habitants dans la zone des dégâts, 209 000 au degré VII, et 184 000 au degré VIII si la
      // secousse est forte, là où l'USGS en a compté 157 000 après le séisme.
      result: {
        model: "allen-2012",
        exposed: 3_040_000,
        figures: [
          { key: "intensity_max", value: 7.4, unit: "ems" },
          { key: "radius_vi", value: 89, unit: "km" },
          { key: "radius_vii", value: 37, unit: "km" },
          { key: "provinces_felt", value: 31, unit: "provinces" },
          { key: "provinces_damage", value: 4, unit: "provinces" },
          { key: "pop_vii", value: 209_000, unit: "people" },
          { key: "pop_vi_high", value: 8_120_000, unit: "people" },
          { key: "pop_vii_high", value: 2_460_000, unit: "people" },
          { key: "pop_viii_high", value: 184_000, unit: "people" },
          { key: "aftershock", value: 5.6, unit: "" },
        ],
        reached: [
          { kind: "province", id: "Al Haouz", name: "Al Haouz", minutes: null, value: 6.1, unit: "ems" },
          { kind: "province", id: "Chichaoua", name: "Chichaoua", minutes: null, value: 5.9, unit: "ems" },
          { kind: "province", id: "Marrakech", name: "Marrakech", minutes: null, value: 5.8, unit: "ems" },
          { kind: "province", id: "Taroudant", name: "Taroudant", minutes: null, value: 5.6, unit: "ems" },
          { kind: "province", id: "Youssoufia", name: "Youssoufia", minutes: null, value: 5, unit: "ems" },
          { kind: "province", id: "Chtouka-Aït Baha", name: "Chtouka-Aït Baha", minutes: null, value: 5, unit: "ems" },
          { kind: "province", id: "Inezgane-Aït Melloul", name: "Inezgane-Aït Melloul", minutes: null, value: 5, unit: "ems" },
          { kind: "province", id: "Agadir Ida-Outanane", name: "Agadir Ida-Outanane", minutes: null, value: 5, unit: "ems" },
          { kind: "province", id: "Rehamna", name: "Rehamna", minutes: null, value: 5, unit: "ems" },
          { kind: "province", id: "Essaouira", name: "Essaouira", minutes: null, value: 4.9, unit: "ems" },
          { kind: "province", id: "El Kelâa des Sraghna", name: "El Kelâa des Sraghna", minutes: null, value: 4.9, unit: "ems" },
          { kind: "province", id: "Ouarzazate", name: "Ouarzazate", minutes: null, value: 4.9, unit: "ems" },
          { kind: "province", id: "Tata", name: "Tata", minutes: null, value: 4.8, unit: "ems" },
          { kind: "province", id: "Safi", name: "Safi", minutes: null, value: 4.8, unit: "ems" },
          { kind: "province", id: "Sidi Bennour", name: "Sidi Bennour", minutes: null, value: 4.6, unit: "ems" },
          { kind: "province", id: "Tiznit", name: "Tiznit", minutes: null, value: 4.5, unit: "ems" },
          { kind: "province", id: "Azilal", name: "Azilal", minutes: null, value: 4.5, unit: "ems" },
          { kind: "province", id: "Fquih Ben Salah", name: "Fquih Ben Salah", minutes: null, value: 4.3, unit: "ems" },
          { kind: "province", id: "Settat", name: "Settat", minutes: null, value: 4.3, unit: "ems" },
          { kind: "province", id: "Béni Mellal", name: "Béni Mellal", minutes: null, value: 4.2, unit: "ems" },
          { kind: "province", id: "El Jadida", name: "El Jadida", minutes: null, value: 4.2, unit: "ems" },
          { kind: "province", id: "Khouribga", name: "Khouribga", minutes: null, value: 4.2, unit: "ems" },
          { kind: "province", id: "Sidi Ifni", name: "Sidi Ifni", minutes: null, value: 4.2, unit: "ems" },
          { kind: "province", id: "Berrechid", name: "Berrechid", minutes: null, value: 4.1, unit: "ems" },
          { kind: "province", id: "Zagora", name: "Zagora", minutes: null, value: 4.1, unit: "ems" },
          { kind: "province", id: "Nouaceur", name: "Nouaceur", minutes: null, value: 4.1, unit: "ems" },
          { kind: "province", id: "Médiouna", name: "Médiouna", minutes: null, value: 4, unit: "ems" },
          { kind: "province", id: "Tinghir", name: "Tinghir", minutes: null, value: 4, unit: "ems" },
          { kind: "province", id: "Guelmim", name: "Guelmim", minutes: null, value: 4, unit: "ems" },
          { kind: "province", id: "Casablanca", name: "Casablanca", minutes: null, value: 4, unit: "ems" },
          { kind: "city", id: "c:M'zouda", name: "M'zouda", minutes: null, value: 6.9, unit: "ems" },
          { kind: "city", id: "c:Douirane", name: "Douirane", minutes: null, value: 6.8, unit: "ems" },
          { kind: "city", id: "c:Amizmiz", name: "Amizmiz", minutes: null, value: 6.9, unit: "ems" },
          { kind: "city", id: "c:Zaouia Annahlia", name: "Zaouia Annahlia", minutes: null, value: 6.8, unit: "ems" },
          { kind: "city", id: "c:Imindounit", name: "Imindounit", minutes: null, value: 7.2, unit: "ems" },
          { kind: "city", id: "c:Sidi Ghanem (Chichaoua)", name: "Sidi Ghanem (Chichaoua)", minutes: null, value: 6.5, unit: "ems" },
          { kind: "city", id: "c:Assif El Mal", name: "Assif El Mal", minutes: null, value: 6.8, unit: "ems" },
          { kind: "city", id: "c:Ouirgane", name: "Ouirgane", minutes: null, value: 6.6, unit: "ems" },
          { kind: "city", id: "c:Lalla Aaziza", name: "Lalla Aaziza", minutes: null, value: 6.8, unit: "ems" },
          { kind: "city", id: "c:Talat N'Yaaqoub", name: "Talat N'Yaaqoub", minutes: null, value: 7.3, unit: "ems" },
          { kind: "city", id: "c:Adassil", name: "Adassil", minutes: null, value: 7.3, unit: "ems" },
          { kind: "city", id: "c:Ouneine", name: "Ouneine", minutes: null, value: 6.6, unit: "ems" },
          { kind: "city", id: "c:Oulad Mtaa", name: "Oulad Mtaa", minutes: null, value: 6.7, unit: "ems" },
          { kind: "city", id: "c:Azgour", name: "Azgour", minutes: null, value: 7.3, unit: "ems" },
          { kind: "city", id: "c:Dar Jamaa", name: "Dar Jamaa", minutes: null, value: 7, unit: "ems" },
          { kind: "city", id: "c:Amghras", name: "Amghras", minutes: null, value: 6.8, unit: "ems" },
          { kind: "city", id: "c:Sidi Badhaj", name: "Sidi Badhaj", minutes: null, value: 6.7, unit: "ems" },
          { kind: "city", id: "c:Tafingoult", name: "Tafingoult", minutes: null, value: 6.6, unit: "ems" },
          { kind: "city", id: "c:Ouazguita", name: "Ouazguita", minutes: null, value: 6.5, unit: "ems" },
          { kind: "city", id: "c:Tizguine", name: "Tizguine", minutes: null, value: 6.9, unit: "ems" },
          { kind: "city", id: "c:Ait Haddou Youssef", name: "Ait Haddou Youssef", minutes: null, value: 6.6, unit: "ems" },
          { kind: "city", id: "c:Imgdal", name: "Imgdal", minutes: null, value: 6.6, unit: "ems" },
          { kind: "city", id: "c:Ighil", name: "Ighil", minutes: null, value: 7.3, unit: "ems" },
          { kind: "city", id: "c:Anougal", name: "Anougal", minutes: null, value: 7.2, unit: "ems" },
          { kind: "city", id: "c:Tigouga", name: "Tigouga", minutes: null, value: 6.7, unit: "ems" },
          { kind: "hospital", id: "h:HC076", name: "Hôpital Mohammed V, Tahannaout", minutes: null, value: 6.1, unit: "ems" },
          { kind: "hospital", id: "h:HC077", name: "Hôpital Mohammed V, Chichaoua", minutes: null, value: 5.9, unit: "ems" },
          { kind: "hospital", id: "h:HC074", name: "CHU Mohammed VI — Hôpital Mère-Enfant, Marrakech", minutes: null, value: 5.8, unit: "ems" },
          { kind: "hospital", id: "h:HC072", name: "CHU Mohammed VI — Hôpital Arrazi, Marrakech", minutes: null, value: 5.8, unit: "ems" },
          { kind: "hospital", id: "h:HC073", name: "CHU Mohammed VI — Hôpital Ibn Tofail, Marrakech", minutes: null, value: 5.7, unit: "ems" },
          { kind: "hospital", id: "h:H4", name: "Hôpital Militaire Avicenne, Marrakech", minutes: null, value: 5.7, unit: "ems" },
          { kind: "hospital", id: "h:HC091", name: "Hôpital Mohammed V, Taroudant", minutes: null, value: 5.6, unit: "ems" },
        ],
        zones: [
          { key: "intensity_7", ring: ringAround(HAOUZ, 37.4) },
          { key: "intensity_6", ring: ringAround(HAOUZ, 89.4) },
          { key: "intensity_5", ring: ringAround(HAOUZ, 195) },
        ],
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
      place: { label: "Zone industrielle, Mohammédia", province: "Mohammadia", region: "Casablanca-Settat", ll: MOHAMMEDIA },
      params: { substanceId: "ammonia", substanceName: "Ammoniac anhydre", spill: "large", windKmh: 18, windFromDeg: 315 },
      toll: { injured: 260, urgent: 45, dead: 4, sheltered: 3_500, units: 6 },
      note: "Vent de nord-ouest, celui qui pousse vers les quartiers d'habitation. Scénario demandé par la Cellule technique du PC opérationnel.",
      status: "computed",
      daysAgo: 21,
      author: tech,
      // Ce résultat est celui que le simulateur enregistre pour cette hypothèse (ADR 0105) : les distances de l'ERG
      // pour l'ammoniac, ses deux périmètres tracés par le moteur, les lieux qu'ils contiennent. Un gabarit ne dit
      // pas de population : le bilan reste celui que l'auteur a posé.
      result: {
        model: "erg",
        exposed: null,
        figures: [
          { key: "isolate_m", value: AMMONIA.isolationM, unit: "m" },
          { key: "protect_km", value: AMMONIA.protectDayKm, unit: "km" },
        ],
        reached: [
          { kind: "hospital", id: "h:HC065", name: "Hôpital Mohammed V, Mohammedia", minutes: 4, value: 1.1, unit: "km" },
          { kind: "unit", id: "u:U8", name: "Unité NRBC du Littoral", minutes: 4, value: 1.1, unit: "km" },
          { kind: "city", id: "c:Mohammedia", name: "Mohammedia", minutes: 4, value: 1.1, unit: "km" },
        ],
        zones: ergZones(MOHAMMEDIA, AMMONIA, true, 315).map((z) => ({ key: z.level, ring: z.ring.map(kept) })),
      },
    },
    {
      id: "SIM-003",
      name: "Lâcher du barrage Lalla Takerkoust",
      hazard: "flood",
      place: { label: "Barrage Lalla Takerkoust", province: "Al Haouz", region: "Marrakech-Safi", ll: [-8.13, 31.36] },
      params: { source: "lake", volumeHm3: 39, durationH: 12, horizonH: 12 },
      toll: { injured: 120, urgent: 15, dead: 12, sheltered: 6_400, units: 8 },
      note: "Hypothèse de crue de projet, vidange d'urgence après un épisode de pluie intense sur le bassin du N'Fis.",
      status: "computed",
      daysAgo: 12,
      author: planif,
      // Ce résultat est celui du modèle pour cette hypothèse, calculé sur le relief réel (ADR 0103) : aucun chiffre n'est posé à la main.
      result: {
        model: "inertial",
        exposed: null,
        figures: [
          { key: "flooded_km2", value: 23.8, unit: "km2" },
          { key: "unsafe_km2", value: 19, unit: "km2" },
          { key: "buildings_km2", value: 14.74, unit: "km2" },
          { key: "max_depth", value: 8.8, unit: "m" },
          { key: "peak_flow", value: 903, unit: "m3s" },
          { key: "volume_in", value: 39, unit: "hm3" },
        ],
        reached: [],
        zones: [
          {
            key: "flooded",
            km2: 23.8,
            ring: [
              [-8.3723, 31.7404], [-8.3565, 31.7387], [-8.3489, 31.7293], [-8.3434, 31.7299], [-8.3469, 31.7258], [-8.3407, 31.7147],
              [-8.3311, 31.7101], [-8.3304, 31.7019], [-8.3125, 31.6849], [-8.3043, 31.6785], [-8.2878, 31.6756], [-8.25, 31.6323],
              [-8.2267, 31.6236], [-8.1979, 31.6002], [-8.1979, 31.5937], [-8.2006, 31.5949], [-8.1958, 31.5551], [-8.191, 31.5464],
              [-8.1834, 31.551], [-8.1889, 31.5393], [-8.1834, 31.5265], [-8.1848, 31.5159], [-8.1622, 31.4896], [-8.1601, 31.4738],
              [-8.1525, 31.4632], [-8.145, 31.4597], [-8.1457, 31.4533], [-8.1381, 31.4503], [-8.1374, 31.4351], [-8.1326, 31.4304],
              [-8.1367, 31.4175], [-8.1216, 31.4099], [-8.1306, 31.3859], [-8.1271, 31.3589], [-8.1374, 31.356], [-8.1306, 31.3624],
              [-8.1313, 31.3888], [-8.1237, 31.4093], [-8.1409, 31.4193], [-8.134, 31.4298], [-8.1402, 31.4345], [-8.1409, 31.4503],
              [-8.1471, 31.4515], [-8.1471, 31.4591], [-8.1539, 31.4621], [-8.1622, 31.4744], [-8.1642, 31.4884], [-8.1869, 31.513],
              [-8.1917, 31.5388], [-8.2006, 31.5452], [-8.1944, 31.5464], [-8.2006, 31.5604], [-8.2061, 31.5627], [-8.2006, 31.5633],
              [-8.2006, 31.5815], [-8.2034, 31.5943], [-8.2123, 31.6072], [-8.2342, 31.6183], [-8.2398, 31.6271], [-8.2548, 31.6329],
              [-8.2706, 31.6534], [-8.2796, 31.6581], [-8.2768, 31.6616], [-8.2899, 31.6744], [-8.3105, 31.6762], [-8.3146, 31.6855],
              [-8.3366, 31.6984], [-8.3558, 31.7328], [-8.3723, 31.7293], [-8.3791, 31.7317], [-8.3819, 31.7288], [-8.3805, 31.7311],
              [-8.3922, 31.734], [-8.3935, 31.7299], [-8.4121, 31.7241], [-8.4279, 31.7276], [-8.4341, 31.72], [-8.4492, 31.7223],
              [-8.4354, 31.7241], [-8.4327, 31.7299], [-8.4224, 31.7299], [-8.4231, 31.734], [-8.4197, 31.7276], [-8.41, 31.7282],
              [-8.408, 31.7328], [-8.3949, 31.7352], [-8.3922, 31.7393], [-8.3826, 31.7352], [-8.375, 31.7358], [-8.3723, 31.7404],
            ],
          },
        ],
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
