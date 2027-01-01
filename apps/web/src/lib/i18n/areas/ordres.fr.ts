// IRIS — chaînes de l'aire « ordres », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans ordres.en.ts et ordres.ar.ts.
//
// Un ordre donné à une unité : accusé réception, empêchement, décision, arrivée
// sur zone, changement d'incident (ADR 0046).

export const ORDRES_FR = {
  inbox: "Ordres reçus",
  kind: { order: "Ordre d'affectation", task: "Tâche du PC tactique", request: "Demande" },
  from: "Donné par {name}",
  accept: "Accuser réception",
  accept_request: "Accepter",

  impede: "Signaler un empêchement",
  impede_title: "Empêchement sur {id}",
  impede_label: "Ce qui vous empêche",
  impede_hint: "Un ordre militaire ne se refuse pas. Celui qui vous a affecté lit cette phrase, puis maintient l'ordre ou vous relève.",
  impede_ph: "Exemple : deux porteurs en panne, départ possible à 14 h",
  impede_done: "Empêchement signalé sur {id}",

  decline: "Refuser",
  decline_title: "Refuser {id}",
  decline_label: "Pourquoi vous refusez",
  decline_hint: "Celui qui vous demande lit cette phrase et cherche ailleurs.",
  decline_ph: "Exemple : unité déjà engagée jusqu'à ce soir",
  decline_done: "{id} : refus envoyé",

  relieve: "Relever",
  relieve_title: "Relever {unit}",
  relieve_label: "Pourquoi vous la relevez",
  relieve_hint: "L'ordre est annulé. Le responsable de l'unité lit cette phrase.",
  relieve_ph: "Exemple : mission remplie, unité attendue à Marrakech",
  relieve_done: "{unit} est relevée",
  relieve_named: "Relever {unit}",

  waiting: "Empêchement signalé à {time}",
  waiting_mine: "En attente de la décision du PC qui vous a affecté. Reprendre l'ordre lève l'empêchement.",
  maintained: "Ordre maintenu à {time}",
  arrived: "Arrivée confirmée à {time}",

  decide: "Trancher",
  decide_named: "Trancher sur l'empêchement de {unit}",
  decide_title: "Empêchement de {unit}",
  decide_said: "Ce que dit l'unité",
  decide_choice: "Votre décision",
  verdict: { maintained: "Maintenir l'ordre", released: "Relever l'unité" },
  verdict_hint: { maintained: "Elle part quand même, avec votre consigne", released: "Son ordre est annulé, le besoin revient dans la file" },
  decide_note: { maintained: "Votre consigne", released: "Un mot pour l'unité" },
  decide_ph: { maintained: "Exemple : partez avec les véhicules disponibles", released: "Facultatif" },
  decide_done: { maintained: "Ordre maintenu pour {unit}", released: "{unit} est relevée" },

  arrival: "Confirmer l'arrivée",
  arrival_named: "Confirmer l'arrivée de {unit}",
  arrival_done: "{unit} : arrivée confirmée",

  /** Une unité que personne ne tient dans IRIS : le poste qui l'a à la radio note ce qu'elle dit. */
  radio: { accepted: "ordre reçu", en_route: "en route", on_site: "sur zone", completed: "mission finie" },
  radio_button: "Noter : {answer}",
  radio_why: "Personne ne tient cette unité dans IRIS. Appelez-la, puis notez ici sa réponse.",
  radio_named: "Noter pour {unit} : {answer}",
  radio_done: "{unit} : {answer}",

  take: "Réaffecter ici",
  take_named: "Réaffecter {unit} à cet incident",
  take_note: "Cette unité sert {from}. Elle le quitte pour {to}, et celui qui l'y avait affectée est prévenu.",

  eyebrow: "Conduite des unités",
  unit: "Unité",
  incident: "Incident",
  given_by: "Affectée par",
  keep: "Annuler",
  failed: "Le geste n'est pas passé. Réessayez.",

  notice: {
    received: "Ordre reçu",
    impeded: "Empêchement signalé",
    maintained: "Ordre maintenu",
    released: "Unité relevée",
    taken: "Change d'incident",
    on_site: "Sur zone, arrivée à confirmer",
    assigned: "Unité affectée, à mettre en œuvre",
    declined: "Ordre refusé",
    done: "Ordre accompli",
    withdrawn: "Unité retirée de l'opération",
    taken_by: "{name} l'affecte à {incident}",
    open: "Ouvrir",
  },
};

export type OrdresDict = typeof ORDRES_FR;
