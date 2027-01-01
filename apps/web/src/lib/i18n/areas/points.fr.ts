// IRIS — chaînes de l'aire « points », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans points.en.ts et points.ar.ts.
//
// Les points d'une opération, écrits par le PC qui la conduit : la synthèse pour
// le COIA, le point de situation pour les autorités civiles (ADR 0047, 0064).

export const POINTS_FR = {
  view: "Points d'opération",
  title: "Points de l'opération",
  write: "Rédiger un point",
  all: "Tous les points",
  empty: "Aucun point à lire.",
  empty_hint: "Le PC FAR tire des comptes rendus une synthèse pour le COIA et un point de situation pour les autorités civiles. Tant qu'il n'y a pas de PC FAR, le PC opérationnel les écrit.",
  empty_mine: "Vous n'avez encore publié aucun point sur cette opération.",
  audience: { coia: "Synthèse au COIA", civil: "Point aux autorités civiles" },
  audience_hint: { coia: "Besoins et moyens engagés compris", civil: "Intérieur, Wali et PC opérationnel, sans moyen militaire non partagé" },
  audience_hint_pco: { coia: "Ce que vous tenez et ce qui manque, pour qu'il décide d'un PC FAR", civil: "Intérieur, Wali et PC opérationnel de la région" },
  state: { nominal: "Maîtrisée", strained: "Tendue", overwhelmed: "Débordée" },
  state_hint: { nominal: "Les moyens suffisent", strained: "Ça tient, avec peu de marge", overwhelmed: "Il faut du renfort" },
  figure: { dead: "Décédés", injured: "Blessés", contaminated: "Contaminés", infected: "Infectés", missing: "Disparus", sheltered: "Personnes abritées", military_dead: "Militaires décédés", military_injured: "Militaires blessés", military_missing: "Militaires disparus", units: "Unités engagées" },
  figures: "Chiffres de l'heure",
  by: "{name}, {role}",
  situation: "Situation",
  actions: "En cours",
  asks: { coia: "Ce qui manque", civil: "Ce qu'on attend d'elles" },
  next: "Prochain point",
  next_at: "Prochain point à {time}",
  next_late: "Attendu depuis {time}",
  open_incident: "Ouvrir {id}",
  filter: "Destinataire",
  filter_all: "Tous",

  modal_title: "Rédiger un point",
  modal_eyebrow: { far: "PC FAR · {id}", pco: "PC opérationnel · {id}" },
  step_who: "Pour qui",
  step_who_hint: "Le COIA et les autorités civiles ne lisent pas le même texte.",
  incident: "Opération",
  step_state: "Où en est l'opération",
  step_words: "Ce qu'il faut savoir",
  step_words_hint: "Les chiffres partent avec le texte, tels qu'IRIS les connaît à l'envoi.",
  reports: "Derniers comptes rendus",
  reports_hint: "Touchez un compte rendu pour le reprendre dans la situation.",
  reports_none: "Aucun compte rendu reçu sur cette opération.",
  insert: "Reprendre le compte rendu de {name}",
  situation_ph: "Ce qui se passe, en trois phrases",
  actions_ph: "Ce que font les unités en ce moment",
  asks_ph: { coia: "Exemple : un second hôpital de campagne", civil: "Exemple : garder la RN10 libre pour les convois" },
  asks_ph_pco: { coia: "Exemple : un détachement de sauvetage lourd et un hôpital de campagne", civil: "Exemple : ouvrir un second abri dans la commune" },
  step_next: "Prochain point",
  delay: { "30": "30 min", "60": "1 h", "120": "2 h", "240": "4 h", "0": "Sans heure" },
  check_who: "Le destinataire",
  check_state: "L'état de l'opération",
  check_situation: "La situation",
  frozen: "Publié, un point est numéroté et ne se modifie plus.",
  send: "Publier",
  sent: { coia: "Synthèse envoyée au COIA", civil: "Point envoyé aux autorités civiles" },
  failed: "Le point n'est pas parti. Réessayez.",

  goes_to: { military: "Reçu aussitôt par le PC tactique et le PC FAR.", civil: "Reçu aussitôt par le PC opérationnel de la région." },
  notice: {
    sitrep: { nominal: "Compte rendu : tout tient", strained: "Compte rendu : entité tendue", overwhelmed: "Compte rendu : entité débordée" },
    due: "{name} attend votre compte rendu",
    point: { coia: "Synthèse du PC FAR", civil: "Point de situation du PC FAR" },
    point_pco: { coia: "Synthèse du PC opérationnel", civil: "Point de situation du PC opérationnel" },
    open: "Lire",
  },
};

export type PointsDict = typeof POINTS_FR;
