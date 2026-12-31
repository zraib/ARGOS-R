// ============================================================================
// IRIS — les échanges de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : le séisme d'Al
// Haouz, vu de chaque canal. `SEED_DEMO_DATA=off` les retire.
//
// Le canal commun est lu par les collaborateurs civils : aucun moyen militaire
// n'y est nommé.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { emptyCommsState, type CommsState, type Message } from "@/modules/comms/domain/conversations";

/** Il y a tant de minutes, l'auteur, ce qu'il a écrit. */
type Line = readonly [ago: number, author: string | null, txt: string, extra?: Pick<Message, "sharedFrom" | "event"> & { minutesToErase?: number }];

const NAMES: Record<string, string> = {
  "a.berrami": DEMO_PEOPLE.coia,
  "r.idrissi": DEMO_PEOPLE.etatMajor,
  "t.mansouri": DEMO_PEOPLE.farChef,
  "d.rami": DEMO_PEOPLE.farPlanification,
  "b.haddad": DEMO_PEOPLE.farOperations,
  "f.alaoui": DEMO_PEOPLE.farLogistique,
  "m.kettani": DEMO_PEOPLE.pctChef,
  "h.amrani": DEMO_PEOPLE.pctSecurite,
  "z.lahlou": DEMO_PEOPLE.pctOperations,
  "y.sabri": DEMO_PEOPLE.pctLogistique,
  "s.guerraoui": "Samir Guerraoui",
  "w.marrakech": "Farid Chafik",
  "a.naciri": "Administratrice générale Amina Naciri",
  "o.chraibi": "Commissaire divisionnaire Nabil Chraibi",
  "k.filali": "Ingénieur principal Karim Filali",
  "l.berrada": "Ingénieure en chef Leila Berrada",
  "i.ouazzani": "Attachée de presse Imane Ouazzani",
  "n.zerouali": "Médecin-Cdt Nadia Zerouali",
  "r.tahiri": DEMO_PEOPLE.abri,
  "p.casa": DEMO_PEOPLE.placeArmes,
};

const HAOUZ = "i-inc-2616";

const THREADS: Record<string, readonly Line[]> = {
  "n-commandement": [
    [190, "a.berrami", "Séisme d'Al Haouz : le PC FAR est activé, chef de PC le colonel Mansouri. Les places d'armes voisines préparent chacune une compagnie de renfort."],
    [178, "p.casa", "Bien reçu. Une compagnie de Casablanca est prête à partir, matériel de déblaiement chargé."],
    [96, "t.mansouri", "Premier bilan consolidé transmis. Je demande de garder la compagnie de Casablanca en réserve : la piste d'Aghbar n'absorbe pas plus de convois."],
    [90, "a.berrami", "Accordé. Elle reste en alerte à Casablanca."],
  ],
  "n-autorites-civiles": [
    [150, "s.guerraoui", "Les gouverneurs des provinces voisines ouvrent leurs salles de crise. Un point commun avec le PC opérationnel à chaque compte rendu du Wali."],
    [141, "w.marrakech", "Reçu. Le PC opérationnel de la région est complet, cinq cellules armées."],
    [44, "a.naciri", "Les familles des disparus appellent les pachaliks. Merci de les orienter vers le numéro du PC : les recherches passent par une seule liste."],
  ],
  "n-pco-marrakech-safi": [
    [165, "w.marrakech", "Tout le PC opérationnel sur ce réseau. Une cellule qui bloque l'écrit ici, je tranche."],
    [120, "k.filali", "Deux abris presque pleins à Amizmiz. Je cherche une salle couverte à Asni."],
    [112, "o.chraibi", "Le complexe sportif d'Asni a tenu, vérifié sur place. Il peut ouvrir ce soir."],
    [108, "k.filali", "Merci. J'y envoie couvertures et cuisine de campagne."],
    [31, "i.ouazzani", "Trois rédactions demandent un bilan. Je ne donne rien avant la relecture."],
  ],
  "n-resp-militaires-marrakech-safi": [
    [70, "n.zerouali", "HMC d'Amizmiz : il me reste une salle d'opération et quatre lits de réanimation. Je prends les urgences vitales, le reste part vers Marrakech."],
  ],
  [`${HAOUZ}-commun`]: [
    [185, "o.chraibi", "La route provinciale vers Ijoukak est coupée au kilomètre 14. Déviation par Ouirgane pour les ambulances."],
    [160, "z.lahlou", "Bien reçu, les évacuations passent par Ouirgane."],
    [98, "l.berrada", "Relevé des sols : le versant au-dessus de Talat N'Yaaqoub bouge encore. Évitez d'y installer des tentes."],
    [52, "t.mansouri", "Talat N'Yaaqoub est rouvert à la circulation, une voie, véhicules légers seulement.", { sharedFrom: DEMO_PEOPLE.pctLogistique }],
    [40, "k.filali", "Parfait, le convoi de vivres part vers Talat N'Yaaqoub."],
  ],
  [`${HAOUZ}-militaire`]: [
    [188, null, `PC FAR activé, chef ${DEMO_PEOPLE.farChef}.`],
    [170, "m.kettani", "PC tactique installé à Amizmiz. Le 3e Bataillon du Génie ouvre la piste d'Aghbar, le 7e Régiment Aéroporté ratisse les douars."],
    [104, "b.haddad", "Deux rotations d'hélicoptère de plus accordées pour cet après-midi. Priorité aux blessés d'Ijoukak."],
    [58, "y.sabri", "Talat N'Yaaqoub est rouvert à la circulation, une voie, véhicules légers seulement."],
    [21, "a.berrami", "Un militaire du génie blessé au pied, évacué, pronostic bon. Sa famille est prévenue."],
  ],
  [`${HAOUZ}-far`]: [
    [130, "t.mansouri", "Chaque cellule me donne ses trois priorités avant le prochain point."],
    [124, "d.rami", "Planification : la piste d'Aghbar, la crue possible de l'oued N'Fis, le relais radio du col."],
    [121, "f.alaoui", "Logistique : gasoil à Amizmiz, eau à Ijoukak, tentes chauffées partout."],
  ],
  [`${HAOUZ}-pct-1`]: [
    [66, "m.kettani", "Relève des équipes de déblaiement en deux vagues, personne ne descend seul."],
    [61, "h.amrani", "Périmètre tenu autour de l'école d'Ijoukak, deux accès seulement."],
  ],
  [`${HAOUZ}-l-operations`]: [
    [88, "o.chraibi", "La Protection civile termine Tizi N'Test et peut basculer vers Ijoukak."],
    [84, "z.lahlou", "Oui, côté est du village. Nous tenons l'ouest."],
    [80, "b.haddad", "Validé. Un seul poste de tri pour les deux, à l'entrée du village."],
  ],
  [`${HAOUZ}-l-logistique`]: [
    [75, "f.alaoui", "Je peux monter 200 tentes chauffées demain matin. Où les voulez-vous ?"],
    [71, "k.filali", "Cent à Asni, cent à Amizmiz. Les pachas ont désigné les terrains."],
    [33, "y.sabri", "Terrain d'Amizmiz reconnu, plat et drainé. Celui d'Asni est à niveler."],
  ],
  [`${HAOUZ}-l-planification`]: [
    [64, "l.berrada", "Pluie annoncée ce soir sur le versant nord. L'oued N'Fis peut monter d'un mètre."],
    [59, "d.rami", "Reçu. Nous retirons les véhicules du lit de l'oued avant la nuit."],
  ],
  [`${HAOUZ}-l-securite`]: [
    [55, "h.amrani", "Trop de voitures de particuliers sur la RN10, elles bloquent les convois."],
    [49, "o.chraibi", "Je fais filtrer à Tahannaout : secours, riverains et vivres seulement."],
  ],
  [`${HAOUZ}-l-chefs`]: [
    [36, "a.naciri", "Le Wali demande que le nombre de disparus soit le même dans tous les bilans."],
    [28, "t.mansouri", "D'accord : un seul chiffre, celui de la liste du PC tactique, et nous le citons tous."],
  ],
  "dm-t.mansouri_w.marrakech": [
    [46, "w.marrakech", "Colonel, puis-je me rendre à Ijoukak demain matin sans gêner les secours ?"],
    [42, "t.mansouri", "Oui, Monsieur le Wali, après la première rotation d'hélicoptères. Le lieutenant-colonel Kettani vous attendra à l'entrée du village."],
  ],
  "dm-n.zerouali_z.lahlou": [[26, "z.lahlou", "Deux urgences vitales partent vers vous, par la route."], [24, "n.zerouali", "Prêts à les recevoir."]],
  "p-demo-aghbar": [
    [62, "b.haddad", "", { event: "created" }],
    [60, "y.sabri", "", { event: "joined" }],
    [57, "b.haddad", "On prépare ici la réouverture de la piste d'Aghbar, sans charger les autres canaux."],
    [54, "y.sabri", "Il me faut deux pelles de plus et un camion-benne."],
    [50, "b.haddad", "Je me trompe de jour, j'efface.", { minutesToErase: 1 }],
  ],
};

const DIRECTS: readonly (readonly [string, string])[] = [["w.marrakech", "t.mansouri"], ["z.lahlou", "n.zerouali"]];

export function demoCommsState(now: Date): CommsState {
  const at = (ago: number) => new Date(now.getTime() - ago * 60_000).toISOString();
  const lines = Object.entries(THREADS)
    .flatMap(([channelId, list]) => list.map((line) => ({ channelId, line })))
    .sort((a, b) => b.line[0] - a.line[0]);
  const state = emptyCommsState();
  lines.forEach(({ channelId, line: [ago, author, txt, extra] }, i) => {
    const { minutesToErase, ...rest } = extra ?? {};
    (state.messages[channelId] ??= []).push({
      id: i + 1, at: at(ago), who: author ? NAMES[author] : "IRIS", initials: author ? author.replace(".", "").slice(0, 2).toUpperCase() : "IR", txt, ...(author ? { author } : {}), ...rest,
      ...(minutesToErase ? { deletedAt: at(ago - minutesToErase) } : {}), seeded: true,
    });
  });
  state.lastId = lines.length;
  state.directs = DIRECTS.map(([a, b]) => ({ id: `dm-${[a, b].sort().join("_")}`, pair: [a, b], at: at(60), seeded: true }));
  state.privates = [{
    id: "p-demo-aghbar", name: "Piste d'Aghbar", owner: "b.haddad", audience: "military", members: ["b.haddad", "y.sabri"],
    invited: [{ matricule: "d.rami", by: "b.haddad", at: at(62) }], at: at(62), seeded: true,
  }];
  // Chacun a lu ce qu'il a écrit et ce qui précédait.
  for (const [channelId, list] of Object.entries(state.messages)) {
    for (const m of list) if (m.author) state.read[m.author] = { ...state.read[m.author], [channelId]: m.id };
  }
  return state;
}

/** L'état sans ses lignes de démonstration ; `removed` : combien de messages sont partis. */
export function withoutDemo(state: CommsState): { state: CommsState; removed: number } {
  let removed = 0;
  const messages: CommsState["messages"] = {};
  for (const [id, list] of Object.entries(state.messages)) {
    const kept = list.filter((m) => m.seeded !== true);
    removed += list.length - kept.length;
    if (kept.length > 0) messages[id] = kept;
  }
  const used = (id: string) => !!messages[id];
  return {
    state: { ...state, messages, directs: state.directs.filter((d) => !d.seeded || used(d.id)), privates: state.privates.filter((p) => !p.seeded || used(p.id)) },
    removed,
  };
}
