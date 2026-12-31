// ============================================================================
// IRIS — textes partagés des registres de Capacité (ADR 0032) : engager des
// ressources sur un incident, les libérer, effacer une entité.
// Les écrans ont chacun leur fichier : annuaire (Personnel), materiel (Moyens
// et équipement), entites (Opsnet, Abris), soins (Hospinet, Morgues).
// ============================================================================

export const REGISTRES_FR = {
  kind: { person: "Personne", vehicle: "Véhicule", stock: "Matériel" },
  holder_kind: { unit: "Unité", hospital: "Établissement de santé", field_hospital: "Hôpital de campagne", shelter: "Abri", morgue: "Site mortuaire" },
  hours: { h: "h", d: "j" },
  relief: "Relève à prévoir",
  incident_closed: "Incident clos : à libérer",
  err_denied: "Geste refusé : ce compte n'a pas ce droit.",
  err_missing: "Introuvable : la liste a pu changer sur un autre poste. Elle est relue.",
  err_conflict: "Le serveur refuse : l'état a changé entre-temps. La liste est relue.",
  err_invalid: "Saisie refusée par le serveur : vérifiez les champs.",
  err_network: "Le serveur ne répond pas. Réessayez.",
  // --- sélection dans une liste ---
  select_row: "Choisir {label}",
  select_all: "Tout choisir dans la liste affichée",
  selected: "{n} choisies",
  selected_one: "1 choisie",
  clear_selection: "Vider la sélection",
  assign_selection: "Engager sur un incident",
  // --- engager ---
  assign: {
    title: "Engager sur un incident",
    incident: "Incident",
    incident_choose: "Choisir un incident ouvert…",
    no_incident: "Aucun incident ouvert n'est visible depuis ce compte : rien à engager.",
    mission: "Mission",
    mission_hint: "Facultatif. Ce que la ressource va faire, lu par l'équipe sur place.",
    mission_ph: "Renfort recherche et sauvetage, secteur nord",
    picks: "Ressources du lot ({n})",
    qty: "Quantité",
    of_stock: "sur {max} en stock",
    remove_pick: "Retirer {label} du lot",
    empty: "Aucune ressource dans le lot.",
    batch: "Quarante ressources au plus par engagement.",
    need_incident: "Choisissez l'incident.",
    qty_problem: "Une quantité de matériel est nulle ou dépasse le stock.",
    busy_note: "{n} ressources déjà engagées ou indisponibles ont été laissées de côté.",
    busy_note_one: "Une ressource déjà engagée ou indisponible a été laissée de côté.",
    submit: "Engager",
    done: "{n} ressources engagées sur {incident}.",
    done_one: "{label} : engagement sur {incident}.",
    loading: "Lecture des incidents ouverts…",
  },
  // --- libérer ---
  release: {
    title: "Libérer de l'incident",
    title_n: "Libérer {n} engagements",
    intro: "Chaque ressource rentre à son entité. Le matériel non rentré est compté comme consommé sur l'incident.",
    back_person: "Disponibilité au retour",
    back_vehicle: "État au retour",
    back: { available: "Disponible", rest: "Repos", maintenance: "En maintenance" },
    returned: "Rentré au parc",
    of_engaged: "sur {qty} engagés",
    consumed: "{n} consommés",
    note: "Observation",
    note_hint: "Facultatif. Gardée avec chaque engagement libéré.",
    submit: "Libérer",
    done: "{n} engagements libérés.",
    done_one: "{label} : libération enregistrée.",
  },
  // --- effacer une entité ---
  erase: {
    button: "Effacer",
    title: "Effacer {name}",
    body: "{name} sera effacé de la station. Ce geste ne se défait pas.",
    guard: "Le serveur refuse tant qu'une personne, un véhicule, un engagement, une mission ou un compte y est rattaché, et dit lequel : mutez ou libérez d'abord.",
    type_id: "Pour confirmer, tapez l'identifiant {id}.",
    yes: "Effacer définitivement",
    done: "{name} effacé de la station.",
    refused: "Effacement refusé",
  },
};

export type RegistresDict = typeof REGISTRES_FR;
