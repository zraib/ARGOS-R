// IRIS — chaînes de la répartition, français (fr).
//
// Ce qui est demandé à gauche, ce qui peut y répondre à droite (ADR 0094) :
// une unité, le matériel d'un dépôt, un hôpital, un abri.

export const REPARTITION_FR = {
  views: "Vue de la répartition",
  view: { desk: "Demandes", engaged: "Unités engagées", convoys: "Convois" },
  figures: { mine: "À vous de répondre", free: "Unités libres", standby: "En attente : {n}", engaged: "Unités engagées", convoys: "Convois en route" },

  list: {
    title: "Ce qui est demandé",
    hint: "Choisissez une demande : ce qui peut y répondre s'affiche.",
    mine: "À vous de répondre",
    elsewhere: "Attendent un autre poste",
    coming: "Réponse en chemin",
    over: "Terminées",
    none_mine: "Aucune demande n'attend votre réponse.",
    error: "Les demandes ne se lisent pas pour l'instant.",
    reinforce: "Renforcer une opération",
    reinforce_hint: "Sans attendre qu'on vous le demande.",
    units: "Unités sur place ou en route : {n}",
    no_units: "Aucune unité engagée",
    late: "Sans réponse",
    by: "Demandé par {who}",
    by_at: "Demandé par {who}, {time}",
  },
  pick: "Aucune demande n'attend et aucune opération n'est en cours.",

  way: { unit: "Une unité", depot: "Du matériel", hospital: "Un hôpital", shelter: "Un abri" },
  ways: "Par quoi répondre",
  ways_hint: "Ce qui est disponible, du plus proche au plus lointain.",
  reinforce_title: "Renforcer l'opération",
  back_declined: "N'ira pas : ordre refusé par {unit}.",
  back_cancelled: "N'ira pas : {unit} a été retiré.",
  not_yours: "Cette demande attend {at} : c'est là qu'on y répond.",
  more: "Voir les autres ({n})",
  away: "à {km} km",
  trip: "environ {t}",

  units: {
    best: "La mieux placée",
    why: "Libre, elle arrive en {eta}, couvre {m} des {r} capacités demandées, et se dit prête à {p}.",
    none: "Aucune unité libre ne sait répondre à cette demande.",
    none_op: "Aucune unité libre n'a les capacités que demande cette opération.",
    none_forward: "Transmettez-la {at}, ou prenez une unité employée ailleurs.",
    none_ask: "Prenez une unité employée ailleurs, ou demandez-en une.",
    rank: "Classer selon",
    ranks: { balanced: "L'équilibre", near: "Le délai", able: "Les capacités" },
    free: "Libres",
    others: "Affectées par un autre poste",
    busy: "Employées ailleurs",
    busy_hint: "En prendre une la retire de son opération.",
    serving: "Déjà sur l'opération",
    serving_hint: "Une tâche leur suffit, sans nouvel ordre.",
    hidden: "Employée sur une opération que vous ne suivez pas : demandez-la au COIA.",
    match: "{m} capacités sur {r}",
    ready: "prête à {p}",
    reason_need: "Répond à {id} : {label}",
    sent: "{unit} part pour {id}",
  },

  hospital: {
    hint: "Composez le convoi qui emmène les blessés, de là où ils sont jusqu'à l'hôpital.",
    free: "Lits libres : {n}",
    icu: "réanimation : {n}",
    unknown: "Lits non déclarés : appelez avant d'envoyer",
    field: "Hôpital de campagne",
    go: "Évacuer vers cet hôpital",
    go_named: "Évacuer vers {nom}",
    none: "Aucun hôpital que vous voyez n'a de lit libre. Demandez un hôpital de campagne, ou transmettez.",
  },
  depot: {
    hint: "Composez le convoi : le matériel sort du dépôt dès qu'il est inscrit.",
    has: "A ce qui est demandé",
    left: "{desig} : {n}",
    go: "Composer le convoi",
    go_named: "Composer un convoi depuis {nom}",
    none: "Aucun dépôt que vous voyez n'a de quoi répondre.",
    unread: "Votre compte ne lit pas les dépôts.",
    not_yours: "Le matériel se prend au PC FAR, au COIA, à la Place d'Armes ou au PC opérationnel. Vous pouvez envoyer ce que vous avez déjà, ou transmettre.",
    other: "Convoi parti d'ailleurs",
  },
  shelter: {
    hint: "L'abri garde les places et inscrit les personnes à leur arrivée. La demande est alors réglée.",
    go: "Orienter vers un abri",
    free: "Places libres : {n}",
    none: "Aucun abri que vous voyez n'a de place. Envoyez de quoi en monter un, ou transmettez.",
    note: "{n} personnes attendues à {nom}",
  },
};

export type RepartitionDict = typeof REPARTITION_FR;
