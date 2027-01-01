// IRIS — chaînes du parcours d'une demande de moyen, français (fr).
//
// Les mêmes mots pour celui qui demande et pour ceux qui répondent (ADR 0045) :
// où la demande attend, qui la traite, et ce qu'on peut en faire.

export const DEMANDES_FR = {
  /** Le nom d'un niveau, puis le même après un verbe (« attend … ») et comme sujet (« … est alerté »). */
  level: { hospital: "Hôpital de rattachement", pct: "PC tactique", far: "PC FAR", coia: "COIA", pco: "PC opérationnel" },
  at: { hospital: "à l'hôpital de rattachement", pct: "au PC tactique", far: "au PC FAR", coia: "au COIA", pco: "au PC opérationnel" },
  who: {
    hospital: "l'hôpital de rattachement", pct: "le PC tactique", far: "le PC FAR", coia: "le COIA", pco: "le PC opérationnel",
    top: "l'État-major général",
  },
  cell: { operations: "Opérations", logistics: "Logistique", medical: "Soutien médical" },
  kind: {
    logistics: "Vivres et matériel", evac: "Évacuation sanitaire", medical: "Moyens médicaux", unit: "Unités", shelter: "Places d'abri",
  },
  kind_sub: {
    logistics: "Traité par la logistique", evac: "Traité par le Soutien médical", medical: "Traité par le Soutien médical",
    unit: "Traité par les opérations", shelter: "Traité par la logistique",
  },
  urgency: { urgent: "Urgent", high: "Prioritaire", medium: "Normal" },
  urgency_hint: {
    urgent: "Des vies en dépendent. Sans réponse en 15 min, IRIS alerte au-dessus.",
    high: "La mission en souffre. Sans réponse en 1 h, IRIS alerte au-dessus.",
    medium: "Peut attendre. Sans réponse en 1 h, IRIS alerte au-dessus.",
  },
  path: "Parcours de la demande",
  waits: "Attend {at} depuis {time}. Cellule qui la traite : {cell}.",
  alert_at: "Sans réponse à {time}, IRIS alerte le niveau au-dessus.",
  alerted: "Restée sans réponse : {who} est alerté depuis {time}.",
  forwarded_note: "Transmise par {name} : {note}",
  stage: { open: "En attente", waiting: "Se prépare", moving: "En chemin", arrived: "Arrivée", settled: "Réglée", refused: "Refusée", withdrawn: "Retirée" },
  /** Ce qui la sert, et où il en est. */
  service: {
    path: "Où en est la réponse",
    steps: { asked: "Demandée", answered: "Répondue", moving: "En chemin", arrived: "Arrivée" },
    convoy: "Convoi « {label} »",
    hidden_convoy: "Convoi",
    unit_moving: "{unit} a reçu l'ordre d'y aller.",
    unit_arrived: "{unit} est sur place.",
    convoy_waiting: "{convoy} se prépare : son départ n'est pas encore donné.",
    convoy_moving: "{convoy} est en route.",
    convoy_arrived: "{convoy} est arrivé.",
    eta: "Attendu vers {time}.",
    follow: "Suivre le convoi",
    receive: "Le convoi est là",
    receive_hint: "Dites-le dès qu'il est déchargé : la demande est alors satisfaite.",
    received: "Demande {id} satisfaite",
  },

  forward: "Transmettre {at}",
  forwarded: "Demande {id} transmise {at}",
  settle: "Régler",
  settle_title: "Régler la demande {id}",
  settle_hint: "Vous répondez avec ce que vous avez, sans engager d'unité. Celui qui demande lit cette phrase.",
  settle_label: "Ce qui a été fait",
  settle_ph: "Deux ambulances prises sur le parc, départ à 14 h",
  settled: "Demande {id} réglée",
  refuse: "Refuser",
  refuse_title: "Refuser la demande {id}",
  refuse_hint: "La demande quitte la file. Celui qui l'a faite reçoit votre motif aussitôt.",
  refuse_label: "Motif du refus",
  refuse_ph: "Moyen déjà engagé ailleurs, délai trop long…",
  refused: "Demande {id} refusée",
  withdraw: "Retirer",
  withdraw_title: "Retirer la demande {id}",
  withdraw_hint: "Elle n'a plus lieu d'être. Le poste qui devait répondre lit ce motif.",
  withdraw_label: "Pourquoi elle n'a plus lieu d'être",
  withdraw_ph: "Doublon, couvert autrement, sans objet…",
  withdrawn: "Demande {id} retirée",
  eyebrow: "Demande de moyen",
  asked_by: "Demandée par",
  operation: "Opération",
  waits_fact: "Attend",
  keep: "Garder dans la file",

  received: "Reçues de vos hôpitaux de campagne",
  received_hint: "Réglez-les avec vos moyens, ou transmettez-les au PC qui conduit l'opération.",

  notice: {
    settled: "Demande réglée : {detail}",
    convoy: "Un convoi part pour vous : {detail}",
    arrived: "Arrivé sur place : {detail}",
    reopened: "{detail} n'ira pas : la demande attend de nouveau",
    forwarded: "Demande transmise {at}",
    overdue: "Sans réponse {at} depuis {min} min",
  },
};

export type DemandesDict = typeof DEMANDES_FR;
