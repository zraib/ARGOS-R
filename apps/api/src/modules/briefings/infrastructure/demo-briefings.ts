// ============================================================================
// IRIS — briefings de DÉMONSTRATION (`SEED_DEMO_DATA=on`) : celui du PC FAR sur
// le séisme d'Al Haouz, donné aux civils, et celui du PC opérationnel sur les
// crues de l'Ourika. `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { Briefing, BriefingParts, BriefingsState } from "@/modules/briefings/domain/briefings";

const lines = (...rows: string[]) => rows.join("\n");

const SEISME: BriefingParts = {
  situation: lines(
    "Séisme de magnitude 5,9 dans la province d'Al Haouz, gravité critique.",
    "Piste d'Aghbar coupée par un éboulement au-dessus d'Ijoukak.",
    "Trois douars sans contact à l'ouest de Talat N'Yaaqoub.",
    "L'hôpital de campagne d'Amizmiz approche de sa capacité.",
  ),
  taken: lines(
    "PC FAR activé pour la région Marrakech-Safi.",
    "Génie dirigé sur Ijoukak, reconnaissance par hélicoptère demandée.",
    "Deux équipes à pied envoyées vers les douars isolés, avec un poste radio.",
  ),
  ahead: lines("De nouvelles répliques restent possibles : bâtiments fragilisés à interdire.", "Nuit froide en altitude pour les familles sans abri."),
  aims: lines("Rétablir le contact avec les trois douars avant la nuit.", "Rouvrir la piste d'Aghbar aux véhicules de secours.", "Dégager l'hôpital de campagne d'Amizmiz par des évacuations vers Marrakech."),
  concept: lines("Effort principal sur l'axe Ijoukak, Talat N'Yaaqoub.", "Évacuations graves par air, les autres par la route d'Asni.", "Hébergement tenu par la Protection civile à Amizmiz."),
  next: lines("PC tactique : rendre compte de chaque douar atteint.", "PC FAR, Logistique : carburant et couvertures pour deux jours.", "PC FAR, Opérations : point de situation au COIA dans deux heures."),
};

const SEISME_CIVIL: BriefingParts = {
  ...SEISME,
  taken: lines("PC FAR activé pour la région Marrakech-Safi.", "Routes et pistes en cours de dégagement vers Ijoukak.", "Équipes envoyées à pied vers les douars isolés."),
  next: lines("PC opérationnel : tenir la liste des familles hébergées à Amizmiz.", "PC opérationnel : garder la RN10 libre pour les secours.", "Prochain point de situation dans deux heures."),
};

const CRUES: BriefingParts = {
  situation: lines("L'oued Ourika déborde à Setti Fatma, le pont est submergé.", "Niveau de l'oued stable depuis une heure."),
  taken: lines("Pont fermé, riverains évacués vers Aghbalou."),
  ahead: lines("De nouvelles averses sont possibles en soirée sur le haut bassin."),
  aims: lines("Mettre tous les riverains exposés à l'abri avant la nuit.", "Garder la route d'Aghbalou ouverte aux secours."),
  concept: lines("Sauvetage en eau vive maintenu à Setti Fatma jusqu'au soir.", "Accueil des familles à Aghbalou par la Protection civile."),
  next: lines("Faire contrôler le pont avant toute réouverture.", "Recenser les familles évacuées."),
};

export function demoBriefings(now: Date): BriefingsState {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const chef = { by: "t.mansouri", byName: DEMO_PEOPLE.farChef, byRole: "far_chef" };
  const pco = { by: "o.chraibi", byName: DEMO_PEOPLE.pcoOperations, byRole: "pco_operations" };
  const briefings: Briefing[] = [
    { id: "BRF-1", n: 1, incidentId: "INC-2617", side: "civil", at: at(-190), parts: CRUES, ...pco, seeded: true },
    { id: "BRF-2", n: 1, incidentId: "INC-2616", side: "military", at: at(-135), parts: SEISME, ...chef, given: { at: at(-120), parts: SEISME_CIVIL, ...chef }, seeded: true },
  ];
  return { briefings, seq: briefings.length };
}
