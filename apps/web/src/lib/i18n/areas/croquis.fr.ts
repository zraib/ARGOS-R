// IRIS — chaînes de l'aire « croquis », français (fr). Référence du type :
// une clé ajoutée ici doit l'être aussi dans croquis.en.ts et .ar.ts.
//
// Le dessin libre sur la carte (ADR 0088), et le panneau « Dessiner » qu'il
// partage avec les périmètres, barrages et itinéraires.

export const CROQUIS_FR = {
  tool: "Zonage et dessin",
  layer: "Croquis",
  official: "Zonage de l'opération",
  official_hint: "Une consigne : tous ceux de l'opération sont prévenus.",
  sketch: "Croquis",
  sketch_hint: "Pour montrer ou préparer : personne n'est prévenu.",
  tools: { point: "Repère", text: "Texte", arrow: "Flèche", line: "Trait", free: "Main levée", zone: "Zone", circle: "Cercle" },
  new: { point: "Nouveau repère", text: "Nouveau texte", arrow: "Nouvelle flèche", line: "Nouveau trait", free: "Dessin à main levée", zone: "Nouvelle zone", circle: "Nouveau cercle" },
  edit: "Modifier « {name} »",
  how: {
    point: "Touchez la carte à l'endroit voulu.",
    text: "Touchez la carte à l'endroit du texte, puis écrivez-le.",
    arrow: "Touchez la carte pour poser le départ, puis la pointe.",
    line: "Touchez la carte pour poser chaque point, dans l'ordre.",
    free: "Appuyez sur la carte et dessinez d'un seul geste.",
    zone: "Touchez la carte pour poser chaque angle, dans l'ordre.",
    circle: "Touchez la carte pour placer le centre.",
  },
  drawn: "Le trait est dessiné.",
  redo: "Recommencer",
  missing: {
    point: "Il manque le point sur la carte.",
    text: "Il manque le point sur la carte.",
    arrow: "Il faut un départ et une pointe.",
    line: "Il faut au moins deux points.",
    zone: "Il faut au moins trois points.",
    circle: "Il manque le centre sur la carte.",
  },
  missing_text: "Écrivez le texte à poser.",

  name: "Nom",
  name_ph: "Exemple : Axe d'effort",
  text: "Texte à écrire",
  text_ph: "Exemple : Poser l'hélicoptère ici",
  color: "Couleur",
  colors: { blue: "Bleu", red: "Rouge", orange: "Orange", green: "Vert", violet: "Violet", black: "Noir" },
  incident: "Opération",
  no_incident: "Sans opération",
  readers: "Qui le voit",
  audience: { me: "Moi seul", military: "Les militaires", civil: "Les civils", all: "Tous" },
  readers_incident: "Seulement parmi ceux qui voient l'opération. Il quitte la carte quand elle se clôt.",
  note: "Remarque",
  save: "Enregistrer",

  loose: "Sans opération",
  none: "Aucun dessin sur la carte. Choisissez ci-dessus ce que vous placez.",
  none_read: "Aucun dessin sur la carte.",
  by: "par {name}",

  card: { operation: "Opération", author: "Dessiné par", edited: "Modifié par", readers: "Vu par" },
  acts: {
    edit: "Modifier",
    erase: "Effacer",
    erase_ask: "Effacer ce croquis de la carte ?",
    erase_yes: "Oui, effacer",
    keep: "Garder",
    become: { perimeter: "En faire un périmètre", route: "En faire un itinéraire", roadblock: "En faire un barrage" },
  },
  done: { drawn: "« {name} » est sur la carte", saved: "« {name} » est modifié", erased: "« {name} » est effacé" },
  legend: { zone: "Zone dessinée, sans consigne", line: "Trait ou flèche", point: "Repère" },
};

export type CroquisDict = typeof CROQUIS_FR;
