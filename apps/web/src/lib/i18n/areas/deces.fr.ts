/** Un mort part vers une morgue, d'un hôpital, d'un hôpital de campagne ou d'un point de tri (ADR 0070). */
export const DECES_FR = {
  declare: "Déclarer un décès",
  declare_patient: "Déclarer le décès",
  entrust: "Confier le corps à une morgue",
  who_hint: "Le nom que l'on connaît. La morgue le valide ensuite.",
  patient: "Le patient",
  patient_other: "Un patient arrivé autrement",
  patient_hint: "Un blessé suivi au tri garde son opération : sa fiche se ferme et son lit se libère.",
  known: "Déjà nommé au bilan",
  known_new: "Pas encore nommé",
  known_hint: "Choisissez-le s'il y figure : il passe des blessés aux morts, sans être compté deux fois.",
  operation: "L'opération où il a été blessé",
  operation_hint: "Le décès compte dans le bilan de l'opération.",
  done: "Corps annoncé. {name} en confirme la réception.",
  /** Fiche de tri. */
  stage: "À la morgue",
  event: "Corps confié à {destination}",
  final: "Corps confié à {name}. La fiche ne change plus.",
  waits: "Décès constaté : le corps attend une morgue.",
  /** Morgue de l'établissement. */
  place: { hospital: "Morgue de l'établissement", field_hospital: "Les corps et leur morgue" },
  place_none: { hospital: "Aucune morgue rattachée à cet établissement", field_hospital: "Un hôpital de campagne n'a pas de morgue" },
  nearest: "la plus indiquée :",
  pending: "{ref} : en attente de réception par {name}",
  pending_none: "Aucun corps en attente de réception depuis ici.",
  waiting: "Corps à confier",
  tab: "Morgue",
  origin: { hospital: "Hôpital", field_hospital: "Hôpital de campagne", field: "Terrain" },
  notice: { announced: "Corps annoncé pour {morgue}, depuis {from} · {name}", received: "Corps reçu par {morgue} · {name}", open: "Ouvrir la morgue" },
};

export type DecesDict = typeof DECES_FR;
