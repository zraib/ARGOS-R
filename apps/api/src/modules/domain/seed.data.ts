import type {
  CommandAct,
  CommandSeat,
  FeedItem,
  Hospital,
  HospitalWard,
  Incident,
  MorgueSite,
  MortuaryRecord,
  Unit,
} from "@/modules/domain/domain.types";
import { DEMO_PEOPLE } from "@/common/demo-people";
import { HOSPITALS_MA } from "@/modules/domain/hospitals.data";
import { pastIncidents } from "@/modules/domain/seed.history";

// ============================================================================
// ARGOS — JEU DE DÉMONSTRATION (lot V-4)
//
// Le jeu précédent n'était pas adapté au workflow : six incidents réduits à un
// titre et une position, SANS description, SANS bilan humain, SANS intervenants.
// Les tableaux de bord par incident (V-3) y étaient donc vides, et les portées
// de visibilité (V-1) n'y étaient pas éprouvables — l'unité la plus proche de
// Casablanca stationnait à 85 km, si bien qu'une place d'armes y voyait
// exactement ZÉRO moyen. Le filtre était juste ; les données ne l'étaient pas.
//
// CE JEU EST CONSTRUIT POUR ÊTRE ÉPROUVÉ. Chaque portée de la doctrine y trouve
// de quoi se démontrer, et de quoi se démentir :
//
//  • RÉGION (wali) — Casablanca-Settat porte quatre opérations, les autres
//    régions le reste. Un wali qui verrait cinq incidents verrait trop.
//
//  • ZONE (place d'armes, 40 km autour de sa ville) — autour de Casablanca :
//        Casablanca      0 km   ✓
//        Mohammedia     23 km   ✓
//        Berrechid      33 km   ✓
//        Benslimane     44 km   ✗  ← le cas limite qui compte
//        Settat         63 km   ✗
//    Benslimane est délibérément placée JUSTE au-delà : un filtre approximatif
//    (par province, par région, par « à peu près ») l'inclurait. Le bon filtre
//    ne le fait pas. Sans ce point, une erreur de 20 % passerait inaperçue.
//
//  • ENTITÉ (responsables hôpital / unité / morgue) — H2 (Casablanca) sert
//    DEUX opérations, H1 (Rabat) trois. Un responsable cantonné à une seule
//    ne verrait pas les autres, et le défaut serait invisible.
//
//  • INCIDENT (conduite déployée) — les opérations ouvertes ont de quoi être
//    conduites : bilan, moyens engagés, sous-incidents.
//
// Les régions sont les valeurs CANONIQUES de `REGIONS_MA` : elles servent de clé
// de visibilité depuis V-1, et une variante orthographique soustrairait
// l'incident au wali concerné.
//
// `seeded: true` marque ce qui appartient à la démonstration : une montée de
// version du seed reconstruit ces lignes et CONSERVE ce qu'un utilisateur a créé
// (voir `domain.service.ts`).
// ============================================================================

/**
 * Identifiants du jeu ANTÉRIEUR à ce lot.
 *
 * Les lignes déjà écrites sur disque ne portent pas `seeded` — elles sont
 * antérieures au marqueur. Sans cette liste, la reconstruction les conserverait
 * comme s'il s'agissait de travail réel, et l'ancien jeu cohabiterait avec le
 * nouveau. Reprise ponctuelle : les montées de version suivantes s'appuient sur
 * le marqueur.
 */
export const LEGACY_SEED_INCIDENT_IDS = new Set([
  "INC-2595", "INC-2598", "INC-2601", "INC-2604", "INC-2606", "INC-2607",
]);

export const LEGACY_SEED_UNIT_IDS = new Set(["U1", "U2", "U3", "U4", "U5", "U6"]);

/**
 * Les identifiants ci-dessus ne désignent la démonstration que dans un
 * instantané écrit AVANT cette version du seed : depuis, chaque ligne semée
 * porte `seeded`, et une ligne sans marqueur est celle d'un opérateur — y
 * compris un « U1 » créé sur une station sans démonstration.
 */
export const LEGACY_MARKERLESS_BEFORE = 6;

/**
 * Date plausible d'une ligne de démonstration : il y a `daysAgo` jours, à
 * l'heure dite (heure locale du serveur) — jamais dans le futur. Calculée au
 * démarrage, pour que l'évolution sur 30 jours du tableau de bord ait de quoi
 * se tracer avec le jeu de démonstration.
 */
export function demoAt(daysAgo: number, hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
  return d.toISOString();
}

// ---------------------------------------------------------------------------
// Unités — réparties pour que les zones de compétence aient un sens
// ---------------------------------------------------------------------------

export const SEED_UNITS: Unit[] = [
  // --- U1..U6 : identifiants HISTORIQUES, inchangés ------------------------
  // Le catalogue d'équipements rattache douze matériels à ces identifiants
  // (`catalog.data.ts`). Les renuméroter aurait réaffecté, sans un mot, le parc
  // du Génie à une unité NRBC. Un identifiant est une RÉFÉRENCE : on l'étend,
  // on ne le réattribue pas.
  { id: "U1", nom: "1er Groupement d'Intervention", ville: "Rabat", cmdt: "Col. Y. Benjelloun", eff: 420, dispo: "deployed", readiness: 92, capabilities: ["sar", "medical", "transmissions"], corps: "pc", x: 196, y: 148, ll: [-6.84, 34.02], seeded: true },
  { id: "U2", nom: "3e Bataillon du Génie", ville: "Marrakech", cmdt: "Lt-Col. A. Tazi", eff: 365, dispo: "deployed", readiness: 78, capabilities: ["genie", "hydraulique"], corps: "far", x: 180, y: 262, ll: [-8.01, 31.63], seeded: true },
  { id: "U3", nom: "7e Régiment Aéroporté", ville: "Agadir", cmdt: "Col. M. El Fassi", eff: 510, dispo: "deployed", readiness: 85, capabilities: ["sar", "medical", "aeroporte"], corps: "far", x: 112, y: 330, ll: [-9.6, 30.42], seeded: true },
  { id: "U4", nom: "2e Groupe Logistique", ville: "Fès", cmdt: "Lt-Col. S. Amrani", eff: 290, dispo: "deployed", readiness: 70, capabilities: ["logistique", "eau"], corps: "far", x: 268, y: 140, ll: [-5.0, 34.03], seeded: true },
  { id: "U5", nom: "5e Bataillon de Soutien", ville: "Oujda", cmdt: "Cdt. H. Berrada", eff: 245, dispo: "deployed", readiness: 88, capabilities: ["logistique", "eau"], corps: "far", x: 378, y: 120, ll: [-1.91, 34.68], seeded: true },
  { id: "U6", nom: "4e Unité NRBC", ville: "Kénitra", cmdt: "Cdt. N. Chraibi", eff: 180, dispo: "standby", readiness: 81, capabilities: ["nrbc"], corps: "far", x: 205, y: 132, ll: [-6.58, 34.26], seeded: true },

  // --- axe Casablanca : ce qu'une place d'armes de Casablanca commande ------
  // Sans ces unités, la zone de 40 km ne contenait AUCUN moyen : le filtre
  // rendait une liste vide, indiscernable d'une panne.
  { id: "U7", nom: "2e Groupement d'Intervention", ville: "Casablanca", cmdt: "Col. R. Sekkat", eff: 460, dispo: "deployed", readiness: 88, capabilities: ["sar", "medical", "transmissions"], corps: "pc", x: 178, y: 172, ll: [-7.59, 33.57], seeded: true },
  { id: "U8", nom: "Unité NRBC du Littoral", ville: "Mohammedia", cmdt: "Lt-Col. K. Bennis", eff: 165, dispo: "deployed", readiness: 94, capabilities: ["nrbc", "medical"], corps: "pc", x: 182, y: 168, ll: [-7.38, 33.69], seeded: true },
  { id: "U9", nom: "Détachement du Génie — Berrechid", ville: "Berrechid", cmdt: "Cdt. A. Hajji", eff: 210, dispo: "deployed", readiness: 76, capabilities: ["genie"], corps: "far", x: 179, y: 180, ll: [-7.59, 33.27], seeded: true },
  // Benslimane est à 44 km de Casablanca : HORS zone. Placée là exprès — c'est
  // le cas qui démasque un filtre trop généreux.
  { id: "U10", nom: "Compagnie de Réserve — Benslimane", ville: "Benslimane", cmdt: "Cne. Y. Filali", eff: 130, dispo: "deployed", readiness: 69, capabilities: ["logistique", "sar"], corps: "gr", x: 184, y: 170, ll: [-7.12, 33.61], seeded: true },

  // --- Détroit et Rif ------------------------------------------------------
  { id: "U11", nom: "Bataillon de Sécurité Civile — Détroit", ville: "Tanger", cmdt: "Lt-Col. O. Mrani", eff: 320, dispo: "deployed", readiness: 83, capabilities: ["sar", "medical", "logistique"], corps: "pc", x: 236, y: 62, ll: [-5.8, 35.77], seeded: true },
  { id: "U12", nom: "Compagnie de Montagne du Rif", ville: "Tétouan", cmdt: "Cne. Z. Lahlou", eff: 155, dispo: "deployed", readiness: 79, capabilities: ["sar", "genie"], corps: "gr", x: 252, y: 74, ll: [-5.37, 35.57], seeded: true },

  // --- Sûreté nationale (DGSN) : les forces de police engageables ----------
  // Sans elles, le réseau d'action ne montrait que trois des cinq corps.
  { id: "U13", nom: "Corps Mobile d'Intervention — Rabat", ville: "Salé", cmdt: "Comm. div. M. Alaoui", eff: 280, dispo: "ready", readiness: 90, capabilities: ["sar", "transmissions"], corps: "dgsn", x: 198, y: 146, ll: [-6.8, 34.05], seeded: true },
  { id: "U14", nom: "Groupe d'Intervention Rapide — Marrakech", ville: "Marrakech", cmdt: "Comm. pr. H. Kettani", eff: 140, dispo: "deployed", readiness: 84, capabilities: ["sar", "medical"], corps: "dgsn", x: 181, y: 260, ll: [-7.99, 31.65], seeded: true },
  { id: "U15", nom: "Groupement des Forces auxiliaires — Al Haouz", ville: "Tahannaout", cmdt: "Insp. B. Oukacha", eff: 220, dispo: "ready", readiness: 86, capabilities: ["logistique", "sar"], corps: "fa", x: 182, y: 268, ll: [-7.95, 31.35], seeded: true },

  // --- Région Sud : trois unités FAR en réserve ----------------------------
  // Dix opérations en cours employaient toutes les autres : une demande d'unité
  // n'avait personne à qui s'adresser, et le PC FAR ne pouvait que reprendre
  // une unité déjà au travail.
  { id: "U16", nom: "Groupe sanitaire mobile — Marrakech", ville: "Marrakech", cmdt: "Méd. Cdt. L. Ghannam", eff: 110, dispo: "ready", readiness: 89, capabilities: ["medical"], corps: "far", x: 180, y: 263, ll: [-8.04, 31.61], seeded: true },
  { id: "U17", nom: "Escadron du Train — Marrakech", ville: "Marrakech", cmdt: "Cdt. R. Oulhaj", eff: 190, dispo: "ready", readiness: 84, capabilities: ["logistique", "eau"], corps: "far", x: 180, y: 260, ll: [-8.06, 31.67], seeded: true },
  { id: "U18", nom: "Compagnie de génie travaux — Benguerir", ville: "Benguerir", cmdt: "Cne. M. Sebbar", eff: 135, dispo: "ready", readiness: 81, capabilities: ["genie"], corps: "far", x: 181, y: 242, ll: [-7.95, 32.24], seeded: true },
];

// ---------------------------------------------------------------------------
// Opérations — chacune avec de quoi être conduite
// ---------------------------------------------------------------------------

/** Un geste de commandement de la démonstration, `minutes` après `at`. */
function seedAct(by: string, byName: string, at: string, minutes: number, note?: string): CommandAct {
  return { by, byName, at: later(at, minutes), ...(note ? { note } : {}) };
}

// Le PC FAR de Marrakech-Safi, activé pour le séisme, conduit aussi les crues
// de l'Ourika ; à Chefchaouen, le Ministère de l'Intérieur a demandé le
// dispositif et le COIA doit encore le composer. Les trois états se voient.
const COIA_ACT = ["a.berrami", DEMO_PEOPLE.coia] as const;
const FAR_SEATS_DEMO: CommandSeat[] = [
  { matricule: "t.mansouri", name: DEMO_PEOPLE.farChef, role: "far_chef" },
  { matricule: "d.rami", name: DEMO_PEOPLE.farPlanification, role: "far_planification" },
  { matricule: "b.haddad", name: DEMO_PEOPLE.farOperations, role: "far_operations" },
  { matricule: "f.alaoui", name: DEMO_PEOPLE.farLogistique, role: "far_logistique" },
];
const PCT_SEATS_DEMO: CommandSeat[] = [
  { matricule: "m.kettani", name: DEMO_PEOPLE.pctChef, role: "pct_chef" },
  { matricule: "h.amrani", name: DEMO_PEOPLE.pctSecurite, role: "pct_securite" },
  { matricule: "z.lahlou", name: DEMO_PEOPLE.pctOperations, role: "pct_operations" },
  { matricule: "y.sabri", name: DEMO_PEOPLE.pctLogistique, role: "pct_logistique" },
];

export const SEED_INCIDENTS: Incident[] = [
  // === CASABLANCA-SETTAT (4) — la région du wali de démonstration ==========

  // Dans la zone de la place d'armes (0 km).
  {
    id: "INC-2612",
    type: "nrbc",
    titre: "Fuite de chlore — port de Casablanca",
    region: "Casablanca-Settat",
    adresse: "Terminal à conteneurs, môle Tarik",
    desc:
      "Rupture d'une vanne sur un conteneur-citerne de chlore gazeux au débarquement. " +
      "Nuage visible dérivant vers l'est. Vent de secteur ouest, 14 km/h. Périmètre " +
      "d'exclusion de 500 m établi, trafic portuaire suspendu.",
    sev: "high",
    st: "prog",
    time: "07:12",
    createdAt: demoAt(0, "07:12"),
    x: 178,
    y: 172,
    ll: [-7.59, 33.57],
    casualties: { dead: 0, injured: 23, missing: 2 },
    responders: { units: ["U7", "U8"], hospitals: ["H2"] },
    nrbc: { family: "C", substanceId: "chlorine", spill: "large", release: "continuous" },
    subIncidents: [
      { id: "SUB-1", type: "toxic_release", sev: "high", note: "Nuage dérivant vers les quartiers est", time: "07:25" },
      { id: "SUB-2", type: "evacuation", sev: "medium", note: "Périmètre de 500 m — 340 personnes", time: "07:40" },
    ],
    seeded: true,
  },
  // 23 km — dans la zone.
  {
    id: "INC-2613",
    type: "industrial",
    titre: "Explosion — raffinerie de Mohammedia",
    region: "Casablanca-Settat",
    adresse: "Zone industrielle portuaire",
    desc:
      "Explosion sur une unité de distillation suivie d'un incendie de bac. Deux bacs " +
      "voisins menacés par rayonnement thermique. Alimentation en mousse en cours " +
      "d'acheminement depuis Casablanca.",
    sev: "high",
    st: "prog",
    time: "05:48",
    createdAt: demoAt(0, "05:48"),
    x: 182,
    y: 168,
    ll: [-7.38, 33.69],
    casualties: { dead: 3, injured: 41, missing: 1 },
    responders: { units: ["U9"], hospitals: ["H2", "H1"] },
    subIncidents: [
      { id: "SUB-1", type: "structure_fire", sev: "high", note: "Bac de brut en feu — risque de propagation", time: "05:55" },
      { id: "SUB-2", type: "mass_casualty", sev: "high", note: "Afflux aux urgences de H2", time: "06:40" },
    ],
    seeded: true,
  },
  // 33 km — dans la zone, tout juste.
  {
    id: "INC-2614",
    type: "road_accident",
    titre: "Carambolage — autoroute A7, Berrechid",
    region: "Casablanca-Settat",
    adresse: "A7, PK 32, sens Casablanca–Marrakech",
    desc:
      "Collision en chaîne de 14 véhicules dont deux poids lourds, par brouillard dense. " +
      "Voie sud coupée dans les deux sens. Désincarcération en cours.",
    sev: "medium",
    st: "prog",
    time: "06:30",
    createdAt: demoAt(0, "06:30"),
    x: 179,
    y: 180,
    ll: [-7.59, 33.27],
    casualties: { dead: 2, injured: 18, missing: 0 },
    responders: { units: ["U1"], hospitals: ["H2"] },
    seeded: true,
  },
  // 44 km — HORS zone. Même région que les trois précédentes : c'est ce qui
  // distingue la portée « zone » de la portée « région ».
  {
    id: "INC-2615",
    type: "flood",
    titre: "Inondations — plaine de Benslimane",
    region: "Casablanca-Settat",
    adresse: "Douars de la rive de l'oued Cherrat",
    desc:
      "Crue soudaine après 80 mm de pluie en six heures. Trois douars isolés, une " +
      "quarantaine de foyers évacués vers le centre communal.",
    sev: "medium",
    st: "open",
    time: "J-1",
    createdAt: demoAt(1, "17:20"),
    x: 184,
    y: 170,
    ll: [-7.12, 33.61],
    casualties: { dead: 0, injured: 6, missing: 3 },
    responders: { units: ["U10"], hospitals: ["H2"] },
    seeded: true,
  },

  // === MARRAKECH-SAFI (2) ==================================================
  {
    id: "INC-2616",
    type: "earthquake",
    titre: "Séisme M5.9 — province d'Al Haouz",
    region: "Marrakech-Safi",
    adresse: "Communes de montagne, versant nord du Haut Atlas",
    desc:
      "Secousse de magnitude 5,9 à 18 km de profondeur, ressentie jusqu'à Marrakech. " +
      "Effondrements de bâti traditionnel en terre dans les douars d'altitude. Accès " +
      "routier coupé sur trois axes de vallée.",
    sev: "high",
    st: "prog",
    time: "06:42",
    createdAt: demoAt(0, "06:42"),
    x: 188,
    y: 286,
    ll: [-8.44, 31.06],
    casualties: { dead: 34, injured: 187, missing: 12 },
    militaryLosses: { dead: 1, injured: 4, missing: 0 },
    declaredMilitary: { dead: 1, injured: 4, missing: 0 },
    responders: { units: ["U2", "U3"], hospitals: ["H4", "H1"] },
    subIncidents: [
      { id: "SUB-1", type: "building_collapse", sev: "high", note: "École communale — deux niveaux effondrés", time: "07:05" },
      { id: "SUB-2", type: "road_cut", sev: "medium", note: "Route de vallée coupée au PK 12", time: "08:20" },
      { id: "SUB-3", type: "isolated_population", sev: "high", note: "Quatre douars sans accès routier", time: "09:15" },
    ],
    command: {
      requested: seedAct("s.guerraoui", "Samir Guerraoui", demoAt(0, "06:42"), 24, "Dégâts étendus sur trois communes de montagne."),
      far: { activated: seedAct(...COIA_ACT, demoAt(0, "06:42"), 41), seats: FAR_SEATS_DEMO },
      tactical: [{ id: "PCT-1", zone: "", installed: seedAct(...COIA_ACT, demoAt(0, "06:42"), 41), seats: PCT_SEATS_DEMO }],
    },
    seeded: true,
  },
  {
    id: "INC-2617",
    type: "flood",
    titre: "Crues de l'oued Ourika",
    region: "Marrakech-Safi",
    adresse: "Vallée de l'Ourika, aval de Setti Fatma",
    desc:
      "Montée rapide des eaux en amont, aggravée par les éboulis consécutifs au séisme. " +
      "Établissements touristiques de fond de vallée évacués.",
    sev: "high",
    st: "prog",
    time: "05:10",
    createdAt: demoAt(0, "05:10"),
    x: 196,
    y: 276,
    ll: [-7.79, 31.32],
    casualties: { dead: 4, injured: 22, missing: 7 },
    responders: { units: ["U5", "U14"], hospitals: ["H4"] },
    command: {
      far: { activated: seedAct(...COIA_ACT, demoAt(0, "05:10"), 160, "Même région, mêmes axes que le séisme."), leadId: "INC-2616", seats: FAR_SEATS_DEMO },
    },
    seeded: true,
  },

  // === TANGER-TÉTOUAN-AL HOCEÏMA (2) =======================================
  {
    id: "INC-2618",
    type: "wildfire",
    titre: "Feu de forêt — massif de Chefchaouen",
    region: "Tanger-Tétouan-Al Hoceïma",
    adresse: "Versants boisés au sud de la ville",
    desc:
      "Front de flammes de 4 km progressant vers le nord-est sous vent de Chergui. " +
      "Deux douars menacés à 2 km du front. Largages aériens suspendus la nuit.",
    sev: "medium",
    st: "prog",
    time: "J-1",
    createdAt: demoAt(1, "13:05"),
    x: 248,
    y: 82,
    ll: [-5.27, 35.17],
    casualties: { dead: 0, injured: 9, missing: 0 },
    responders: { units: ["U11", "U12"], hospitals: ["H1"] },
    command: {
      requested: seedAct("s.guerraoui", "Samir Guerraoui", demoAt(1, "13:05"), 190, "Deux douars menacés : les moyens civils ne suffisent plus."),
    },
    seeded: true,
  },
  {
    // Al Hoceïma relève de Tanger-Tétouan-Al Hoceïma. L'ancien jeu la rattachait
    // à « L'Oriental » — une erreur sans conséquence tant que la région n'était
    // qu'un libellé, mais qui, depuis V-1, l'aurait montrée au mauvais wali.
    id: "INC-2619",
    type: "landslide",
    titre: "Glissement de terrain — Al Hoceïma",
    region: "Tanger-Tétouan-Al Hoceïma",
    adresse: "Route provinciale 5208, corniche",
    desc:
      "Pan de falaise effondré sur la chaussée après plusieurs jours de pluie. " +
      "Circulation interrompue, deux véhicules ensevelis.",
    sev: "medium",
    st: "open",
    time: "J-1",
    createdAt: demoAt(1, "09:40"),
    x: 300,
    y: 94,
    ll: [-3.93, 35.25],
    casualties: { dead: 1, injured: 3, missing: 2 },
    responders: { units: [], hospitals: ["H1"] },
    seeded: true,
  },

  // === AUTRES RÉGIONS (3) ==================================================
  {
    id: "INC-2620",
    type: "epidemic",
    titre: "Foyer de choléra suspecté — province de Zagora",
    region: "Drâa-Tafilalet",
    adresse: "Communes rurales de la vallée du Drâa",
    desc:
      "Quarante-trois cas de diarrhée aiguë en cinq jours, deux décès. Prélèvements " +
      "en cours d'acheminement. Point d'eau collectif suspecté.",
    sev: "high",
    st: "prog",
    time: "J-2",
    createdAt: demoAt(2, "11:15"),
    x: 214,
    y: 320,
    ll: [-5.84, 30.33],
    casualties: { dead: 2, injured: 43, missing: 0 },
    responders: { units: ["U4"], hospitals: ["H4"] },
    seeded: true,
  },
  {
    id: "INC-2621",
    type: "storm",
    titre: "Tempête côtière — port de Tanger Med",
    region: "Tanger-Tétouan-Al Hoceïma",
    adresse: "Digue nord et terminal passagers",
    desc:
      "Rafales à 110 km/h et houle de 6 m. Deux navires en difficulté au mouillage, " +
      "opérations portuaires suspendues.",
    sev: "medium",
    st: "open",
    time: "03:20",
    createdAt: demoAt(0, "03:20"),
    x: 240,
    y: 58,
    ll: [-5.5, 35.89],
    casualties: { dead: 0, injured: 4, missing: 1 },
    responders: { units: [], hospitals: ["H1"] },
    seeded: true,
  },
  {
    // Opération CLOSE : le tableau de bord doit rester consultable, mais on n'y
    // déploie plus de poste (règle V-2).
    id: "INC-2622",
    type: "industrial",
    titre: "Fuite d'ammoniac — entrepôt frigorifique d'Agadir",
    region: "Souss-Massa",
    adresse: "Zone industrielle d'Aït Melloul",
    desc:
      "Fuite sur circuit de réfrigération, colmatée après quatre heures. Site ventilé " +
      "et rendu à l'exploitant. Opération close.",
    sev: "low",
    st: "closed",
    time: "J-3",
    createdAt: demoAt(3, "08:30"),
    closedAt: demoAt(3, "12:45"),
    x: 112,
    y: 330,
    ll: [-9.6, 30.42],
    casualties: { dead: 0, injured: 11, missing: 0 },
    responders: { units: ["U3"], hospitals: ["H5"] },
    closure: {
      validated: seedAct("s.guerraoui", "Samir Guerraoui", demoAt(3, "12:45"), 0, "Fuite colmatée, site ventilé et rendu à l'exploitant."),
    },
    seeded: true,
  },
  // Une année d'opérations closes et archivées : la matière du retour d'expérience (ADR 0085).
  ...pastIncidents({ by: "s.guerraoui", byName: "Samir Guerraoui" }),
];

// ---------------------------------------------------------------------------
// Établissements et sites — la démonstration autour du séisme d'Al Haouz
// (INC-2616) et des crues de l'Ourika (INC-2617)
// ---------------------------------------------------------------------------

/** `at` décalé de `minutes`, sans jamais dépasser le présent. */
function later(at: string, minutes: number): string {
  return new Date(Math.min(Date.parse(at) + minutes * 60_000, Date.now() - 60_000)).toISOString();
}

// Un sous-incident porte une heure : le même jour que l'incident, jamais avant lui.
for (const i of SEED_INCIDENTS) {
  for (const s of i.subIncidents ?? []) {
    const [h, m] = s.time.split(":").map(Number);
    const d = new Date(i.createdAt ?? Date.now());
    d.setHours(h, m, 0, 0);
    s.createdAt = later(d.toISOString(), 0);
  }
}

const SEISME_AT = SEED_INCIDENTS.find((i) => i.id === "INC-2616")?.createdAt ?? demoAt(0, "06:42");
const CRUES_AT = SEED_INCIDENTS.find((i) => i.id === "INC-2617")?.createdAt ?? demoAt(0, "05:10");

/**
 * Le référentiel hospitalier tel que le code le sème.
 *
 * Noms, positions et capacités en lits viennent du référentiel et sont semés
 * dans tous les cas. L'OCCUPATION (lits et réanimation occupés), l'effectif et
 * la flotte sanitaire ne sont que des estimations de démonstration : sans
 * démonstration, ils partent à zéro et `reportedAt` reste absent tant que
 * l'établissement n'a rien déclaré. Avec, les chiffres sont réputés déclarés
 * une heure avant le démarrage.
 */
export function hospitalSeeds(demo: boolean): Hospital[] {
  const reportedAt = new Date(Date.now() - 60 * 60_000).toISOString();
  return HOSPITALS_MA.map((h) =>
    demo
      ? { ...h, reportedAt, seeded: true }
      : { ...h, occ: 0, reaOcc: 0, staff: 0, amb: 0, heli: 0, seeded: true },
  );
}

/** Champs d'un hôpital qui disent son état du moment — à zéro tant qu'il n'a rien déclaré. */
export const HOSPITAL_FIGURES = ["occ", "reaOcc", "staff", "amb", "heli"] as const;

/** Services de soins du réseau militaire — pilotés par le responsable de chaque établissement. */
export const WARD_SEEDS: HospitalWard[] = [
  { id: "W-101", hid: "H1", nom: "Réanimation polyvalente", lits: 48, occ: 39, statut: "saturated", chef: "Pr. A. Benkirane" },
  { id: "W-102", hid: "H1", nom: "Chirurgie de guerre", lits: 120, occ: 88, statut: "open", chef: "Col. M. Sabri" },
  { id: "W-103", hid: "H1", nom: "Urgences", lits: 60, occ: 51, statut: "open", chef: "Cdt. L. Ouazzani" },
  { id: "W-104", hid: "H1", nom: "Brûlés", lits: 24, occ: 14, statut: "open", chef: "Cdt. S. Alaoui" },
  { id: "W-201", hid: "H2", nom: "Réanimation", lits: 30, occ: 21, statut: "open", chef: "Cdt. K. Tahiri" },
  { id: "W-202", hid: "H2", nom: "Traumatologie", lits: 90, occ: 74, statut: "open", chef: "Cne. R. Belkadi" },
  { id: "W-301", hid: "H3", nom: "Réanimation", lits: 24, occ: 12, statut: "open", chef: "Cne. H. Mansouri" },
  { id: "W-302", hid: "H3", nom: "Médecine interne", lits: 80, occ: 53, statut: "open" },
  { id: "W-401", hid: "H4", nom: "Réanimation", lits: 36, occ: 34, statut: "saturated", chef: "Cdt. N. Berrada" },
  { id: "W-402", hid: "H4", nom: "Chirurgie orthopédique", lits: 110, occ: 101, statut: "saturated", chef: "Cne. Y. Fadili" },
  { id: "W-403", hid: "H4", nom: "Urgences séisme", lits: 70, occ: 62, statut: "open", chef: "Cne. I. Charki" },
  { id: "W-501", hid: "H5", nom: "Réanimation", lits: 20, occ: 17, statut: "saturated", chef: "Cne. O. Rachidi" },
  { id: "W-502", hid: "H5", nom: "Chirurgie", lits: 85, occ: 68, statut: "open" },
  { id: "W-601", hid: "H6", nom: "Réanimation", lits: 12, occ: 5, statut: "open", chef: "Lt. F. Naciri" },
  { id: "W-602", hid: "H6", nom: "Médecine générale", lits: 60, occ: 31, statut: "open" },
  { id: "W-701", hid: "H7", nom: "Réanimation", lits: 8, occ: 3, statut: "open" },
  { id: "W-702", hid: "H7", nom: "Médecine générale", lits: 45, occ: 22, statut: "open" },
];

/**
 * Les sites mortuaires de départ — la morgue suit la logique des hôpitaux :
 * une morgue RÉGIONALE (institut médico-légal, grande, équipée) par grande
 * région, des morgues DE VILLE (chambres mortuaires d'établissement), chacune
 * rattachée à l'hôpital qui l'abrite.
 */
export const MORGUE_SEEDS: readonly MorgueSite[] = [
  { id: "M1", nom: "Institut médico-légal — HMI Mohammed V", ville: "Rabat", region: "Rabat-Salé-Kénitra", province: "Rabat", level: "regional", type: "hospital", hospitalId: "H1", capacity: 60, staff: 18, statut: "op", kind: "fixed", code: "RBT", ll: [-6.8498, 33.9716] },
  { id: "M2", nom: "Chambre mortuaire — HM Avicenne", ville: "Marrakech", region: "Marrakech-Safi", province: "Marrakech", level: "city", type: "hospital", hospitalId: "H4", capacity: 45, staff: 14, statut: "op", kind: "fixed", code: "MRK", ll: [-8.0136, 31.6465] },
  { id: "M3", nom: "Site mortuaire de circonstance — Amizmiz", ville: "Amizmiz", region: "Marrakech-Safi", province: "Al Haouz", level: "city", type: "temporary", capacity: 80, staff: 11, statut: "partial", kind: "fixed", code: "AMZ", ll: [-8.2417, 31.2186] },
  { id: "M4", nom: "Morgue régionale — HM Moulay Youssef", ville: "Casablanca", region: "Casablanca-Settat", province: "Casablanca", level: "regional", type: "hospital", hospitalId: "H2", capacity: 90, staff: 22, statut: "op", kind: "fixed", code: "CAS", ll: [-7.6114, 33.5822] },
  { id: "M5", nom: "Morgue régionale — HM Avicenne", ville: "Marrakech", region: "Marrakech-Safi", province: "Marrakech", level: "regional", type: "hospital", hospitalId: "H4", capacity: 70, staff: 16, statut: "op", kind: "fixed", code: "MRR", ll: [-8.0102, 31.6438] },
  { id: "M6", nom: "Chambre mortuaire — HM Moulay Ismaïl", ville: "Meknès", region: "Fès-Meknès", province: "Meknès", level: "city", type: "hospital", hospitalId: "H3", capacity: 30, staff: 8, statut: "op", kind: "fixed", code: "MKN", ll: [-5.5473, 33.8935] },
  { id: "M7", nom: "Morgue régionale — HM Ben Sergao", ville: "Agadir", region: "Souss-Massa", province: "Agadir Ida-Ou-Tanane", level: "regional", type: "hospital", hospitalId: "H5", capacity: 50, staff: 12, statut: "op", kind: "fixed", code: "AGA", ll: [-9.5495, 30.3811] },
  // Déployée après le séisme : elle reçoit les corps au plus près et les transfère vers M3 ou M5.
  { id: "MM1", nom: "Morgue mobile — Talat N'Yaaqoub", ville: "Talat N'Yaaqoub", region: "Marrakech-Safi", province: "Al Haouz", type: "truck", capacity: 20, staff: 6, statut: "op", kind: "mobile", code: "MM1", ll: [-8.2491, 30.9954], deployment: { site: "Piste d'accès, 2 km au nord de Talat N'Yaaqoub", ll: [-8.2491, 30.9954], incidentId: "INC-2616", at: later(SEISME_AT, 9 * 60), by: "demo-far_logistique" } },
];

/**
 * Registre DVI de démonstration. Il désignait INC-2606 et INC-2607, que le jeu
 * ne sème plus depuis V-4 : il suit désormais le séisme (INC-2616) et les
 * crues de l'Ourika (INC-2617), avec des dates qui suivent les leurs.
 */
export const MORTUARY_RECORD_SEEDS: MortuaryRecord[] = [
  { id: "DVI-1", mid: "M3", reference: "AH-2026-001", incidentId: "INC-2616", foundAt: "Douar Tinzert", sex: "m", ageRange: "40-55", status: "identified", samples: ["dental", "fingerprint"], identifiedAs: "M. Brahim Ait Oussaid", idAuthority: "prosecutor", idAuthorityRef: "Procureur du Roi, Marrakech", admittedAt: later(SEISME_AT, 38), updatedAt: later(SEISME_AT, 26 * 60) },
  { id: "DVI-2", mid: "M3", reference: "AH-2026-002", incidentId: "INC-2616", foundAt: "Douar Tinzert", sex: "f", ageRange: "20-35", status: "in_progress", samples: ["dna"], admittedAt: later(SEISME_AT, 53), updatedAt: later(SEISME_AT, 11 * 60) },
  { id: "DVI-3", mid: "M3", reference: "AH-2026-003", incidentId: "INC-2616", foundAt: "Piste RP2010", sex: "unknown", status: "unidentified", samples: [], admittedAt: later(SEISME_AT, 4 * 60 + 23), updatedAt: later(SEISME_AT, 4 * 60 + 23) },
  { id: "DVI-6", mid: "MM1", reference: "MM1-2026-001", incidentId: "INC-2616", foundAt: "Douar Tnirt", sex: "f", ageRange: "60-75", status: "unidentified", samples: ["fingerprint"], admittedAt: later(SEISME_AT, 11 * 60), updatedAt: later(SEISME_AT, 11 * 60) },
  { id: "DVI-7", mid: "MM1", reference: "MM1-2026-002", incidentId: "INC-2616", foundAt: "Douar Tnirt", sex: "m", ageRange: "30-45", status: "in_progress", samples: ["dna", "fingerprint"], admittedAt: later(SEISME_AT, 12 * 60), updatedAt: later(SEISME_AT, 14 * 60) },
  { id: "DVI-4", mid: "M2", reference: "MK-2026-014", incidentId: "INC-2617", foundAt: "Oued Ourika", sex: "m", ageRange: "10-18", status: "released", samples: ["dna", "dental"], identifiedAs: "Youssef El Alaoui", idAuthority: "forensic_police", idAuthorityRef: "Police technique et scientifique, Marrakech", releasedTo: "Famille El Alaoui (père)", admittedAt: later(CRUES_AT, 90), updatedAt: later(CRUES_AT, 40 * 60) },
  { id: "DVI-5", mid: "M2", reference: "MK-2026-015", incidentId: "INC-2617", foundAt: "Oued Ourika", sex: "f", ageRange: "55-70", status: "identified", samples: ["fingerprint"], identifiedAs: "Mme Fatima Benhima", idAuthority: "prosecutor", idAuthorityRef: "Procureur du Roi, Marrakech", admittedAt: later(CRUES_AT, 120), updatedAt: later(CRUES_AT, 38 * 60) },
];

/** Champs d'un dossier DVI semé qui ont changé depuis V-4 (incident désigné, dates, autorité) : ignorés pour reconnaître une graine. */
export const MORTUARY_SEED_DRIFT = ["incidentId", "admittedAt", "updatedAt", "idAuthority", "idAuthorityRef"] as const;

/** Le fil de démonstration : la déclaration de chaque incident, comme le serveur l'écrit, et les premières heures du séisme. */
const FEED_ROWS: FeedItem[] = [
  { time: "07:12", at: later(SEISME_AT, 30), incidentId: "INC-2616", c: "bg-danger-500", txt: "Réplique M4.2 enregistrée — Al Haouz" },
  { time: "07:02", at: later(SEISME_AT, 20), incidentId: "INC-2616", c: "bg-or-500", txt: "7e Régiment Aéroporté : 120 personnels héliportés vers Amizmiz" },
  { time: "06:55", at: later(SEISME_AT, 13), incidentId: "INC-2616", c: "bg-blue-500", txt: "EVASAN : 14 blessés graves transférés vers HM Avicenne" },
  { time: "06:48", at: later(SEISME_AT, 6), incidentId: "INC-2616", c: "bg-green-500", txt: "HMC Amizmiz opérationnel — capacité 60 lits" },
  { time: "06:42", at: SEISME_AT, incidentId: "INC-2616", c: "bg-danger-500", txt: "Séisme M5.9 détecté, épicentre province d'Al Haouz" },
  ...SEED_INCIDENTS.filter((i) => i.id !== "INC-2616" && !i.archived).map((i): FeedItem => ({ time: i.time, at: i.createdAt, incidentId: i.id, c: "bg-danger-500", txt: `${i.id} — ${i.titre}` })),
];
export const FEED_SEEDS: FeedItem[] = FEED_ROWS.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));

