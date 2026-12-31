// IRIS — chaînes de l'aire « suivi », français (fr). Référence du type :
// une clé ajoutée ici doit l'être aussi dans suivi.en.ts et .ar.ts.
//
// Les moyens suivis par un traceur ou par un téléphone, sur la carte et dans le
// registre, et le partage de sa propre position (ADR 0067).

export const SUIVI_FR = {
  layer: "Moyens suivis",
  mk: "{nom} — moyen suivi, {etat}",
  state: { moving: "En mouvement", stopped: "À l'arrêt", old: "Position ancienne" },
  legend: {
    military: "Moyen militaire suivi, orienté selon son cap",
    civil: "Moyen civil suivi",
    old: "Position de plus de 15 minutes",
  },
  card: {
    operation: "Opération",
    elsewhere: "Une autre opération",
    kind: "Nature",
    position: "Position relevée",
    speed: "Vitesse",
    tracker: "Traceur",
    phone: "Téléphone de {compte}",
  },
  off_register: "« {id} » n'est plus dans son registre",
  see: "Voir sur la carte",

  pick: {
    /** L'entité à qui est le véhicule, la personne ou l'article. */
    holder: "À qui est ce moyen",
    holder_choose: "Choisir l'entité",
    choose: { vehicle: "Choisir le véhicule", personnel: "Choisir la personne", equipment: "Choisir l'article" },
    loading: "Lecture du registre…",
    failed: "Le registre n'a pas pu être lu : {why}.",
    failed_why: { denied: "votre compte n'y a pas accès", error: "liaison coupée" },
    none: "Aucun moyen de cette nature dans vos registres.",
  },
  incident_auto: "Celle où le moyen est engagé",

  share: {
    start: "Partager ma position",
    stop: "Arrêter de partager ma position",
    hint: "Votre position s'affiche sur la carte des PC tant qu'IRIS reste ouvert sur cet appareil.",
    hint_unit: "Votre position s'affiche sur la carte des PC, au nom de votre unité, tant qu'IRIS reste ouvert sur cet appareil.",
    on: "Position partagée",
    waiting: "Recherche de votre position…",
    sent: "Envoyée à {time}",
    stopped: "Votre position n'est plus partagée : elle a quitté la carte.",
    stop_failed: "Le partage est arrêté sur cet appareil, mais le serveur n'a pas répondu : votre dernière position peut rester sur la carte.",
  },
};

export type SuiviDict = typeof SUIVI_FR;
