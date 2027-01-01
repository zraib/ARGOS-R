// ============================================================================
// IRIS — une année d'opérations passées, pour la démonstration
//
// Closes et archivées : elles ne pèsent sur aucun écran de conduite, et donnent
// au retour d'expérience (ADR 0085) de quoi compter. Chacune garde les unités
// qui y ont servi, leurs horaires et le mot de celui qui a clos.
//
// Une date est un jour du CALENDRIER (le feu en été, la neige en hiver) : elle
// tombe toujours à sa dernière occurrence, dans les douze mois écoulés.
// ============================================================================

import type { CommandAct, Incident } from "@/modules/domain/domain.types";

/** Une unité engagée : minutes après la déclaration. */
export interface PastEngagement {
  incidentId: string;
  unitId: string;
  issued: number;
  accepted: number;
  enRoute: number;
  onSite: number;
  completed: number;
}

interface PastOperation {
  id: string;
  type: string;
  titre: string;
  region: string;
  adresse?: string;
  sev: Incident["sev"];
  /** « MM-JJ HH:MM », heure de la station. */
  on: string;
  /** Durée, en heures. */
  hours: number;
  ll: [number, number];
  toll: [dead: number, injured: number, missing: number];
  /** Unité, puis minutes de l'ordre, de l'acceptation, du départ et de l'arrivée. */
  units: [unitId: string, issued: number, accepted: number, enRoute: number, onSite: number][];
  lesson: string;
}

const PAST: readonly PastOperation[] = [
  { id: "INC-2550", type: "coldwave", titre: "Neige — villages isolés du plateau d'Azilal", region: "Béni Mellal-Khénifra", sev: "medium", on: "01-09 03:30", hours: 52, ll: [-6.57, 31.96], toll: [0, 2, 0], units: [["U4", 35, 46, 95, 430]], lesson: "Le matériel est parti de Fès et a mis sept heures. En placer à Azilal dès qu'une neige orange est annoncée." },
  { id: "INC-2551", type: "coldwave", titre: "Neige — véhicules bloqués au col de Tizi n'Tichka", region: "Drâa-Tafilalet", sev: "medium", on: "01-27 22:10", hours: 19, ll: [-7.38, 31.29], toll: [0, 5, 0], units: [["U14", 14, 18, 31, 148], ["U2", 30, 36, 58, 205]], lesson: "Fermer le col avant la nuit, pas après les premiers véhicules bloqués." },
  { id: "INC-2552", type: "landslide", titre: "Glissement de terrain — route de Taounate", region: "Fès-Meknès", sev: "low", on: "02-18 14:05", hours: 30, ll: [-4.65, 34.54], toll: [0, 1, 0], units: [["U4", 20, 27, 48, 141]], lesson: "La déviation a été tracée en deux heures ; la garder prête pour les pluies suivantes." },
  { id: "INC-2553", type: "flood", titre: "Crue de l'oued Martil — Tétouan", region: "Tanger-Tétouan-Al Hoceïma", sev: "high", on: "03-02 05:40", hours: 61, ll: [-5.28, 35.61], toll: [1, 14, 0], units: [["U12", 12, 17, 29, 52], ["U11", 18, 23, 34, 96]], lesson: "Les abris ont ouvert après l'eau. Il manque un plan de crue pour Tétouan." },
  { id: "INC-2554", type: "road_accident", titre: "Collision de deux autocars — Settat", region: "Casablanca-Settat", sev: "medium", on: "03-21 07:15", hours: 7, ll: [-7.62, 33.0], toll: [3, 31, 0], units: [["U9", 9, 12, 19, 47]], lesson: "Trois hôpitaux prévenus en même temps : aucun n'a été saturé. À refaire." },
  { id: "INC-2555", type: "nrbc", titre: "Fuite de chlore — station de traitement d'eau de Berrechid", region: "Casablanca-Settat", sev: "medium", on: "04-06 11:30", hours: 6, ll: [-7.59, 33.27], toll: [0, 9, 0], units: [["U8", 7, 10, 21, 64]], lesson: "Le périmètre a été posé sous le vent avant l'arrivée de l'unité : aucun blessé de plus." },
  { id: "INC-2556", type: "storm", titre: "Vents violents — plaine de la Moulouya", region: "L'Oriental", sev: "low", on: "04-19 16:45", hours: 15, ll: [-2.93, 34.92], toll: [0, 3, 0], units: [["U5", 22, 28, 50, 108]], lesson: "Les groupes électrogènes ont tenu l'hôpital. Vérifier leur carburant avant chaque alerte de vent." },
  { id: "INC-2557", type: "industrial", titre: "Incendie d'entrepôt — Aïn Sebaâ", region: "Casablanca-Settat", sev: "medium", on: "05-12 09:20", hours: 11, ll: [-7.54, 33.61], toll: [0, 12, 0], units: [["U7", 5, 7, 12, 29]], lesson: "L'exploitant n'avait pas la liste des produits stockés : la demander avant, pas pendant." },
  { id: "INC-2558", type: "building_collapse", titre: "Effondrement d'un immeuble — médina de Fès", region: "Fès-Meknès", sev: "high", on: "05-30 13:10", hours: 33, ll: [-4.98, 34.06], toll: [4, 11, 0], units: [["U4", 8, 11, 18, 36], ["U13", 15, 19, 33, 178]], lesson: "Les ruelles ne laissent pas passer un camion. Prévoir du matériel porté à dos." },
  { id: "INC-2559", type: "wildfire", titre: "Feu de forêt — forêt d'Izarène", region: "Tanger-Tétouan-Al Hoceïma", sev: "medium", on: "06-17 15:40", hours: 27, ll: [-5.62, 34.86], toll: [0, 4, 0], units: [["U11", 16, 21, 33, 129]], lesson: "Les points d'eau n'étaient pas sur la carte ; ils y sont maintenant." },
  { id: "INC-2560", type: "wildfire", titre: "Feu de forêt — Bab Taza", region: "Tanger-Tétouan-Al Hoceïma", sev: "high", on: "07-03 14:25", hours: 58, ll: [-5.2, 35.06], toll: [0, 13, 0], units: [["U12", 11, 15, 26, 88], ["U11", 13, 18, 31, 117]], lesson: "Le vent a tourné à 17 h. Évacuer les douars sous le vent dès le premier rapport, sans attendre." },
  { id: "INC-2561", type: "wildfire", titre: "Feu de forêt — cédraie d'Azrou", region: "Fès-Meknès", sev: "medium", on: "07-15 12:50", hours: 41, ll: [-5.22, 33.43], toll: [0, 6, 0], units: [["U4", 19, 26, 44, 122]], lesson: "Aucun plan ne couvre les feux de la région : tout a été décidé sur place." },
  { id: "INC-2562", type: "wildfire", titre: "Feu de forêt — djebel Moussa, Fnideq", region: "Tanger-Tétouan-Al Hoceïma", sev: "medium", on: "07-24 16:05", hours: 22, ll: [-5.41, 35.89], toll: [0, 3, 0], units: [["U11", 8, 11, 17, 58]], lesson: "L'unité était déjà en alerte pour la chaleur : elle est partie en six minutes." },
  { id: "INC-2563", type: "wildfire", titre: "Feu de forêt — forêt de la Maâmora", region: "Rabat-Salé-Kénitra", sev: "low", on: "08-05 15:15", hours: 14, ll: [-6.55, 34.07], toll: [0, 1, 0], units: [["U1", 10, 14, 25, 61]], lesson: "Éteint avant la nuit grâce aux pistes coupe-feu, dégagées au printemps." },
  { id: "INC-2564", type: "road_accident", titre: "Chute d'un autocar — route du Tizi n'Test", region: "Marrakech-Safi", sev: "high", on: "08-14 19:40", hours: 13, ll: [-8.37, 30.86], toll: [9, 22, 0], units: [["U14", 9, 13, 20, 131], ["U3", 24, 29, 46, 98]], lesson: "L'hélicoptère est arrivé avant les ambulances. Le demander d'emblée en montagne." },
  { id: "INC-2565", type: "flood", titre: "Crue éclair — haute vallée de l'Ourika", region: "Marrakech-Safi", sev: "high", on: "08-22 17:30", hours: 29, ll: [-7.76, 31.24], toll: [2, 9, 1], units: [["U14", 6, 9, 14, 55], ["U15", 15, 20, 33, 71]], lesson: "Le plan a été déclenché vingt minutes après la crue. Le déclencher à l'annonce." },
  { id: "INC-2566", type: "flood", titre: "Crue éclair de l'oued Ghéris — Goulmima", region: "Drâa-Tafilalet", sev: "high", on: "09-07 18:20", hours: 46, ll: [-4.96, 31.69], toll: [3, 7, 2], units: [["U4", 31, 40, 88, 455]], lesson: "Aucune unité à moins de sept heures de route. La région a besoin d'un détachement en saison des orages." },
  { id: "INC-2567", type: "flood", titre: "Crue de l'oued Souss — Oulad Teïma", region: "Souss-Massa", sev: "medium", on: "09-19 20:10", hours: 25, ll: [-9.21, 30.39], toll: [0, 8, 0], units: [["U3", 10, 14, 24, 57]], lesson: "Les gués ont été fermés à temps : aucun véhicule emporté." },
  { id: "INC-2568", type: "maritime", titre: "Chalutier en détresse au large de Dakhla", region: "Dakhla-Oued Ed-Dahab", sev: "medium", on: "10-02 02:35", hours: 17, ll: [-16.1, 23.6], toll: [0, 4, 1], units: [["U3", 26, 33, 70, 385]], lesson: "La Marine Royale était sur place en deux heures ; passer par elle d'abord." },
  { id: "INC-2569", type: "earthquake", titre: "Séisme M4,9 — province de Driouch", region: "L'Oriental", sev: "medium", on: "10-11 21:50", hours: 38, ll: [-3.39, 34.98], toll: [0, 16, 0], units: [["U5", 17, 22, 41, 152], ["U12", 29, 35, 57, 248]], lesson: "Les écoles ont été contrôlées avant la rentrée du lundi. Garder la liste des bâtiments à voir en premier." },
  { id: "INC-2570", type: "flood", titre: "Inondations — quartiers bas de Tétouan", region: "Tanger-Tétouan-Al Hoceïma", sev: "medium", on: "10-24 04:30", hours: 34, ll: [-5.36, 35.58], toll: [0, 10, 0], units: [["U12", 9, 13, 21, 38]], lesson: "Deuxième crue de l'année au même endroit, toujours sans plan." },
  { id: "INC-2571", type: "flood", titre: "Crue de l'oued Tensift — Chichaoua", region: "Marrakech-Safi", sev: "low", on: "11-08 06:15", hours: 18, ll: [-8.76, 31.55], toll: [0, 2, 0], units: [["U2", 13, 18, 30, 94]], lesson: "Le pont de Chichaoua a tenu. Le faire contrôler avant la prochaine crue." },
  { id: "INC-2572", type: "storm", titre: "Tempête — port de Larache", region: "Tanger-Tétouan-Al Hoceïma", sev: "medium", on: "11-16 19:05", hours: 21, ll: [-6.16, 35.2], toll: [0, 5, 1], units: [["U11", 15, 19, 30, 101]], lesson: "Consigner les bateaux au port dès la vigilance orange." },
  { id: "INC-2573", type: "road_accident", titre: "Carambolage dans le brouillard — autoroute de Settat", region: "Casablanca-Settat", sev: "medium", on: "11-29 08:40", hours: 8, ll: [-7.6, 33.1], toll: [1, 19, 0], units: [["U9", 7, 9, 15, 41]], lesson: "La bretelle de Berrechid sert de point de regroupement : elle est à noter au plan." },
  { id: "INC-2574", type: "coldwave", titre: "Neige — Ifrane et Boulemane", region: "Fès-Meknès", sev: "medium", on: "12-08 23:20", hours: 44, ll: [-4.73, 33.36], toll: [0, 3, 0], units: [["U4", 24, 31, 57, 163]], lesson: "Les familles des douars isolés ont manqué de bois au deuxième jour. En prévoir trois." },
  { id: "INC-2575", type: "flood", titre: "Inondations — quartier El Alia, Mohammedia", region: "Casablanca-Settat", sev: "medium", on: "12-14 17:45", hours: 20, ll: [-7.38, 33.69], toll: [0, 6, 0], units: [["U10", 12, 20, 31, 68], ["U7", 16, 19, 28, 54]], lesson: "Les pompes étaient à Benslimane. En garder deux à Mohammedia d'octobre à mars." },
];

/** Plus près que cela, l'opération d'hier se confondrait avec celles du jour : elle remonte à l'an dernier. */
const SETTLED_DAYS = 10;

/** La dernière fois que le calendrier a vu ce jour, à cette heure. */
export function lastSeen(on: string, now: Date = new Date()): Date {
  const [month, day, hour, minute] = on.split(/[- :]/).map(Number);
  const limit = now.getTime() - SETTLED_DAYS * 86_400_000;
  const at = (year: number) => new Date(year, month - 1, day, hour, minute);
  const thisYear = at(now.getFullYear());
  return thisYear.getTime() <= limit ? thisYear : at(now.getFullYear() - 1);
}

const MINUTE = 60_000;

/** Les opérations passées, telles que le registre les garde. */
export function pastIncidents(closer: Pick<CommandAct, "by" | "byName">, now: Date = new Date()): Incident[] {
  return PAST.map((p): Incident => {
    const start = lastSeen(p.on, now);
    const end = new Date(start.getTime() + p.hours * 60 * MINUTE).toISOString();
    const [dead, injured, missing] = p.toll;
    return {
      id: p.id,
      type: p.type,
      titre: p.titre,
      region: p.region,
      sev: p.sev,
      st: "closed",
      archived: true,
      time: p.on.slice(6),
      createdAt: start.toISOString(),
      closedAt: end,
      // Le schéma du pays, à l'échelle des autres fiches de la démonstration.
      x: Math.round(112 + (p.ll[0] + 9.6) * 31.2),
      y: Math.round(330 - (p.ll[1] - 30.42) * 49.7),
      ll: p.ll,
      casualties: { dead, injured, missing },
      responders: { units: p.units.map(([id]) => id), hospitals: [] },
      closure: { validated: { ...closer, at: end, note: p.lesson } },
      seeded: true,
    };
  });
}

/** Les unités qui y ont servi, et leurs horaires. */
export const PAST_ENGAGEMENTS: readonly PastEngagement[] = PAST.flatMap((p) =>
  p.units.map(([unitId, issued, accepted, enRoute, onSite]) => ({ incidentId: p.id, unitId, issued, accepted, enRoute, onSite, completed: p.hours * 60 })),
);
