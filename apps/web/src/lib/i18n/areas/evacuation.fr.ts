// ============================================================================
// IRIS — textes de l'évacuation des blessés (ADR 0048)
//
// Le lit demandé, réservé ou refusé ; ce qu'un établissement voit arriver ; les
// fenêtres du triage (point, fiche, nouveau tri). Chaque phrase dit qui répond
// et ce qui se passe ensuite. Les libellés de l'écran de tri sont dans
// `conduite.triage`.
// ============================================================================

export const EVACUATION_FR = {
  // --- ce que servent les points ---
  scope: "Choisir une opération ou un hôpital de campagne",
  scope_all: "Tout",
  serves: { incident: "Opération", field_hospital: "Entrée d'un hôpital de campagne" },
  serves_none: "Point sans opération",

  // --- fenêtres du point ---
  point_eyebrow: "Triage · point de tri",
  s_serves: "Ce qu'il sert",
  s_serves_hint: "Les fiches du point suivent cette opération, et les hôpitaux proposés sont les plus proches d'elle.",
  s_name: "Son nom",
  s_name_hint: "Le nom que les équipes emploient à la radio.",
  check_serves: "Ce que sert le point",
  check_point_name: "Un nom qu'aucun point ouvert ne porte",
  remove_eyebrow: "Triage · retrait",

  // --- fenêtres de la fiche ---
  victim_eyebrow: "Triage · nouvelle fiche",
  s_tag: "L'étiquette",
  s_color: "La catégorie START",
  s_color_hint: "Elle fixe l'ordre des soins et des départs.",
  s_where: "Où la victime est triée",
  s_care: "Ce qu'il lui faut",
  s_care_hint: "Le service nécessaire range les hôpitaux proposés. Un militaire est d'abord proposé à un hôpital militaire.",
  specialty: "Service nécessaire",
  specialty_none: "Pas encore connu",
  who: "La victime est",
  who_civil: "Un civil",
  who_military: "Un militaire",
  who_private: "Seuls les militaires lisent cette mention.",
  military: "Militaire",
  check_tag: "Une étiquette pas encore enregistrée",
  check_color: "Une catégorie",
  check_point: "Un point de tri ouvert",
  retriage_title: "Retrier {tag}",
  retriage_eyebrow: "Triage · nouveau tri",
  release_title: "Laisser {tag} libre après soins",
  release_eyebrow: "Triage · fin de prise en charge",
  release_step: "Elle ne revient pas dans le registre",
  release_hint: "La victime quitte le dispositif et sa fiche ne change plus. Un lit réservé pour elle est rendu.",
  remove_title: "Retirer la fiche {tag}",
  remove_step: "Ce qui disparaît",
  remove_hint: "À réserver aux saisies en double : la fiche et son historique disparaissent, et le lit réservé est rendu.",
  file_eyebrow: "Fiche de tri",

  // --- parcours ---
  path: "Parcours de la victime",
  steps: { tagged: "Triée", bed: "Lit réservé", route: "En route", admitted: "Admise" },
  steps_now: { tagged: "Tri", bed: "Lit à réserver", route: "Départ attendu", admitted: "Arrivée" },
  bed_section: "Le lit",
  bed_none: "Aucun lit n'est demandé. Personne ne part sans lit réservé.",
  bed_asked: "Lit demandé à {site} par {name}, {when}.",
  bed_wait: "Sans réponse depuis {n} min",
  bed_reserved_by: "Lit réservé à {site} par {name}, {when}.",
  bed_reserved_auto: "Lit réservé à {site} d'office, sur sa dernière déclaration : personne n'y répond dans IRIS.",
  bed_state: { asked: "Demandé", reserved: "Réservé" },
  refusals_n: "Refus : {n}",
  refusals: "Refus reçus",
  refusal: "{site} : {reason}",

  // --- gestes ---
  ask: "Demander un lit",
  ask_other: "Choisir un autre hôpital",
  cancel_asked: "Retirer la demande",
  cancel_reserved: "Rendre le lit",
  cancelled: "Le lit de {tag} est rendu.",
  answer: "Répondre à la demande",
  go: {
    depart: "Lancer le départ",
    arrive: "Confirmer l'arrivée",
    return: "Annuler le départ",
    admit: "Admettre ici",
    release: "Laisser libre après soins",
  },
  moved: {
    depart: "{tag} est en route, l'établissement est prévenu.",
    arrive: "Arrivée de {tag} confirmée.",
    return: "Départ de {tag} annulé, le lit est rendu.",
    admit: "{tag} est admise.",
    release: "{tag} est laissée libre.",
  },

  // --- choisir l'établissement ---
  bed_title: "Un lit pour {tag}",
  bed_eyebrow: "Évacuation sanitaire",
  bed_step: "L'établissement",
  bed_step_hint: "Du plus indiqué au moins indiqué : service nécessaire, hôpital militaire pour un militaire, rattachement, réanimation, distance. Vous choisissez.",
  bed_loading: "Recherche des lits libres…",
  bed_empty: "Aucun établissement ne déclare de lit libre.",
  bed_best: "Le plus indiqué",
  bed_free: "Lits libres : {n}",
  bed_icu: "Réanimation : {n}",
  bed_km: "{n} km",
  bed_spec: { yes: "Service assuré", no: "Service non assuré", unknown: "Services non déclarés" },
  bed_attached: "Rattachement",
  bed_refused: "A déjà refusé : {reason}",
  bed_answers: "Son responsable répond dans IRIS. Le départ attend son accord ; s'il refuse, IRIS propose le suivant.",
  bed_auto: "Personne n'y répond dans IRIS : le lit est réservé tout de suite, sur sa dernière déclaration. Prévenez l'établissement.",
  bed_more: "Voir {n} de plus",
  bed_ask: "Demander le lit",
  bed_book: "Réserver le lit",
  bed_asked_done: "Lit demandé à {site} pour {tag}.",
  bed_booked_done: "Lit réservé à {site} pour {tag}.",
  check_site: "Un établissement choisi",
  need: "Il lui faut",
  from: "Départ",
  to: "Vers",

  // --- répondre ---
  answer_title: "Refuser {tag}",
  answer_eyebrow: "Demande de lit",
  answer_step: "Pourquoi vous ne pouvez pas la recevoir",
  answer_hint: "L'équipe de tri lit ce motif, et IRIS lui propose aussitôt l'établissement suivant.",
  answer_label: "Motif",
  answer_ph: "Ce que l'équipe de tri doit savoir…",
  answer_reasons: ["Plus de lit libre dans ce service", "Bloc opératoire saturé", "Spécialiste absent", "Établissement touché par l'événement"],
  answer_send: "Envoyer le refus",
  accepted_done: "Lit réservé pour {tag}. L'équipe de tri peut lancer le départ.",
  refused_done: "Refus envoyé pour {tag}.",
  check_reason: "Un motif",

  // --- ce qu'un établissement voit arriver ---
  tab_arrivals: "Arrivées",
  tab_entry: "Tri et blessés",
  arrivals: {
    asked: "Demandes de lit",
    asked_hint: "Le départ attend votre réponse.",
    coming: "En route",
    coming_hint: "Confirmez l'arrivée : le lit réservé devient un lit occupé.",
    expected: "Lit réservé, départ attendu",
    admitted: "Arrivés",
    empty: "Aucun blessé n'est annoncé vers cet établissement.",
    beds: "Lits libres : {free} · réservés : {reserved}",
  },
  row_from: "Depuis {point}",
  row_asked: "Demandé par {name}, {when}",
  row_left: "Parti {when}",
  row_reserved: "Réservé {when}",
  row_in: "Arrivé {when}",
  reserve: "Réserver le lit",
  refuse: "Refuser",
  open_file: "Ouvrir la fiche {tag}",
  entry_none: "Aucun point de tri à l'entrée. Ouvrez-en un pour enregistrer les arrivées.",

  // --- hôpital de campagne tenu par son responsable ---
  field_kept: "Tenu par son responsable, qui en déclare lui-même les lits et l'occupation. Vous pouvez le replier, le rouvrir, changer l'opération qu'il sert ou lui désigner un directeur.",

  // --- historique ---
  ev: {
    bed_asked: "Lit demandé à {destination}",
    bed_reserved: "Lit réservé à {destination}",
    bed_refused: "{destination} ne peut pas la recevoir : {reason}",
    bed_cancelled: "Lit rendu à {destination}",
  },

  // --- cloche ---
  notice: {
    asked: "Lit demandé à {site} par {name}",
    accepted: "{site} a réservé le lit : départ possible",
    refused: "{site} ne peut pas la recevoir : {reason}",
    next: "ensuite, {site}",
    withdrawn: "Demande retirée, le lit est rendu",
    departed: "En route vers {site}",
    open: "Ouvrir la fiche ou les arrivées",
  },
};

export type EvacuationDict = typeof EVACUATION_FR;
