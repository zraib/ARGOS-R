// IRIS — chaînes de l'aire « bons », français (fr). Référence du type :
// une clé ajoutée ici doit l'être aussi dans bons.en.ts et .ar.ts.
//
// Les bons de travail : la logistique les donne et les contrôle, l'unité les
// exécute ou en demande un (ADR 0066).

export const BONS_FR = {
  views: "Vue des bons de travail",
  view_board: "Tableau",
  view_list: "Liste",
  board_only_cancelled: "Aucun bon en cours. Bons annulés : {n}, visibles dans la liste.",
  board_see_list: "Voir la liste",
  caption: "Liste des bons de travail",
  search_ph: "Rechercher un bon (réf., objet, unité)…",
  empty: "Aucun bon de travail pour l'instant.",
  empty_create: "Aucun bon de travail. Utilisez « {action} » pour créer le premier.",
  col_empty: "Aucun bon",
  open_named: "Ouvrir le bon {id}",
  no_unit: "Votre compte ne tient aucune unité : aucun bon ne peut lui être adressé.",

  kpi: { open: "Bons ouverts", late: "En retard" },
  col: { subject: "Objet", unit: "Unité", assignee: "Exécutant", due: "Échéance", created: "Ouvert", incident: "Opération", place: "Lieu à remettre en état", cancel: "Motif d'annulation" },
  priority: { low: "Basse", medium: "Moyenne", high: "Haute", urgent: "Urgente" },
  status: { requested: "Demandé", approved: "Approuvé", assigned: "Assigné", inprogress: "En cours", done: "Terminé", verified: "Vérifié", cancelled: "Annulé" },
  /** Ce que le bon attend, et de qui. */
  awaits: {
    requested: "La logistique approuve cette demande, ou la refuse.",
    approved: "Il manque un exécutant pour commencer.",
    assigned: "L'exécutant peut commencer.",
    inprogress: "L'unité dit quand le travail est terminé.",
    done: "La logistique contrôle le travail : elle le vérifie ou le renvoie.",
    verified: "Travail contrôlé : le bon est clos.",
    cancelled: "Bon annulé : il ne change plus.",
  },
  /** Le tableau : une colonne par personne attendue, pas par état du registre. */
  columns: { ask: "À approuver", todo: "À faire", doing: "En cours", check: "À contrôler", over: "Vérifiés" },
  waits: { logistics: "Attendent la logistique", unit: "Attendent l'unité", none: "Travail clos", you: "À vous d'agir" },
  late: "En retard",
  late_since: "En retard : échéance {when}",
  unassigned: "Sans exécutant",
  incident_hidden: "Une autre opération",

  give: { title: "Créer un bon de travail", submit: "Donner le bon", done: "Bon donné à l'unité." },
  ask: { title: "Demander un travail", submit: "Envoyer la demande", done: "Demande envoyée à la logistique.", hint: "La logistique l'approuve, puis votre unité l'exécute." },
  edit: { title: "Corriger le bon {id}", submit: "Enregistrer", done: "Bon corrigé.", moves: "L'exécutant sera à désigner dans la nouvelle unité." },
  step_work: "Le travail",
  step_who: "Pour qui, et pour quand",
  step_incident: "Pour une opération",
  unit_choose: "Choisir l'unité",
  unit_hint: "La Gendarmerie Royale demande elle-même ses travaux.",
  unit_order: "Celles qui ont la capacité du travail d'abord, puis les plus proches.",
  unit_line: "{name} · {city}, à {km} km",
  unit_serves: "{line} (sur l'opération)",
  due_hint: "Passée cette heure sans que le travail soit terminé, l'unité et la logistique sont alertées.",
  due_past: "Cette échéance est déjà passée.",
  assignee_ph: "Nom de l'exécutant",
  assignee_hint: "Vous pouvez laisser l'unité le désigner.",
  incident_none: "Aucune opération",
  ck: { subject: "Un objet", unit: "Une unité", due: "Une échéance à venir", assignee: "Un exécutant", reason: "Un motif", changed: "Une correction" },

  act: {
    approved: "Approuver",
    assigned: "Confirmer l'exécutant",
    inprogress: "Commencer le travail",
    done: "Travail terminé",
    verified: "Vérifier et clore",
    back: "Renvoyer à l'unité",
    assign: "Désigner l'exécutant",
    reassign: "Changer l'exécutant",
    edit: "Corriger",
    cancel: "Annuler le bon",
    refuse: "Refuser la demande",
    withdraw: "Retirer la demande",
    incident: "Ouvrir l'opération",
    damage: "Voir le constat",
  },
  back_said: "À reprendre : {reason}",
  back_reason: "Ce qui est à reprendre",
  cancel_reason: "Pourquoi",
  updated: "Bon mis à jour.",

  /** Dans la fiche d'une opération. */
  works: { title: "Travaux", none: "Aucun travail en cours pour cette opération.", all: "Tous les bons de l'opération" },

  /** Dans la fiche d'une unité ou d'un parc. */
  tab: "Bons de travail",
  tab_empty: "Aucun bon de travail pour cette unité.",
  tab_all: "Ouvrir tous les bons",

  notice: {
    requested: "Demande un travail",
    given: "Travail confié à l'unité",
    approved: "Travail approuvé",
    changed: "Bon de travail corrigé",
    withdrawn: "Travail confié à une autre unité",
    done: "Travail terminé, à contrôler",
    returned: "Travail à reprendre",
    cancelled: "Bon de travail annulé",
    late: "Travail en retard",
    open: "Ouvrir le bon",
  },
};

export type BonsDict = typeof BONS_FR;
