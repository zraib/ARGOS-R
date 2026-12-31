// IRIS — chaînes de l'aire « communiques », français (fr). Référence du type :
// une clé ajoutée ici doit l'être aussi dans communiques.en.ts et .ar.ts.
//
// Les communiqués de presse : la Cellule communication rédige, le PC FAR vérifie
// ce qui touche aux militaires, le Wali approuve (ADR 0055).

export const COMMUNIQUES_FR = {
  eyebrow: "Ce qui est dit au public",
  waits: { none: "Rien ne vous attend ici.", one: "Un communiqué vous attend.", many: "{n} communiqués vous attendent." },
  write: "Rédiger un communiqué",
  rail: "Communiqués par étape",
  stages: { draft: "Brouillon", check: "En vérification", approval: "Chez le Wali", approved: "À diffuser", out: "Diffusé", dropped: "Abandonné" },
  back_to_write: "À reprendre",
  metric: { check: "En vérification", approval: "Chez le Wali", approved: "À diffuser", out: "Diffusés" },
  none: "Aucun communiqué sur vos opérations.",
  none_write: "Aucun communiqué. Rédigez le premier : il partira au Wali, et au PC FAR s'il parle des militaires.",
  none_here: "Aucun communiqué à cette étape.",
  back: "Tous les communiqués",
  denied: "Ce registre n'est pas ouvert à votre fonction.",
  load_error: "Les communiqués n'ont pas pu être lus.",
  yours: "À vous",

  corrects: "Rectifie {id}",
  written_by: "Rédigé par {name}, {when}",
  open_incident: "Ouvrir {id}",
  text: "Texte du communiqué",
  returned: "{name} demande une reprise",
  hidden: "Ce texte nomme « {name} », que les autorités civiles ne voient pas dans IRIS. Le transmettre, c'est le rendre public.",

  track: "Circuit",
  desk: { far: "PC FAR", coia: "COIA" },
  circuit: { written: "Cellule communication", check: "Vérification militaire", approval: "Wali", out: "Diffusion" },
  now: { written: "En cours d'écriture", check: "Vérifie ce qui touche aux militaires", approval: "Son accord est attendu", out: "Approuvé, reste à diffuser" },
  done: { written: "Envoyé par {name}", check: "Vérifié par {name}", approval: "Approuvé par {name}", out: "Diffusé par {name}" },
  todo: { written: "Écrit le texte", check: "Si le texte parle des militaires", approval: "Approuve le texte", out: "Après l'accord du Wali" },
  skip: "Le texte ne parle pas des militaires",
  history: "Historique",
  steps: { sent: "Envoyé", checked: "Vérifié", approved: "Approuvé", returned: "Renvoyé", recalled: "Repris", out: "Diffusé", dropped: "Abandonné" },
  outlets: { agency: "Agence de presse", broadcast: "Radio et télévision", online: "Site et réseaux sociaux", local: "Affichage et annonces locales" },

  acts: {
    send: "Envoyer", edit: "Modifier", drop: "Abandonner", check: "Transmettre au Wali", approve: "Approuver", return: "Renvoyer",
    recall: "Reprendre", issue: "Noter la diffusion", correct: "Rédiger un rectificatif", copy: "Copier le texte",
  },
  done_toast: {
    draft: "Brouillon enregistré", check_far: "Envoyé au PC FAR, qui le vérifie", check_coia: "Envoyé au COIA, qui le vérifie", approval: "Envoyé au Wali", checked: "Transmis au Wali",
    approved: "Approuvé. La Cellule communication peut le diffuser", returned: "Renvoyé à la Cellule communication", recalled: "Repris. Il refera tout le chemin", out: "Diffusion notée", dropped: "Brouillon abandonné", copied: "Texte copié",
  },
  copy_failed: "La copie n'est pas permise par ce navigateur. Sélectionnez le texte.",
  failed: "Rien n'a été enregistré. Réessayez.",

  compose: {
    title_new: "Rédiger un communiqué", title_edit: "Modifier le communiqué", title_correct: "Rédiger un rectificatif",
    eyebrow: "Cellule communication · {id}",
    incident: "Opération",
    step_text: "Ce qu'on dit au public",
    step_text_hint: "Des phrases courtes : ce qui se passe, ce que chacun doit faire.",
    title: "Titre", title_ph: "Exemple : Où trouver un abri à Amizmiz",
    text: "Texte", text_ph: "Ce qui s'est passé, ce que font les secours, ce que les habitants doivent faire",
    correct_title: "Rectificatif : {title}",
    from_point: "Reprendre le point de situation", from_point_hint: "{id}, du PC FAR, {when}",
    from_toll: "Reprendre le bilan", toll: "Bilan : {figures}.",
    step_circuit: "Qui le relit avant le Wali",
    auto: "Selon le texte", auto_sub: "Le PC FAR le vérifie s'il parle des militaires",
    ask: "Toujours le PC FAR", ask_sub: "Il le vérifie dans tous les cas",
    step_then: "Et maintenant",
    then_send: "Envoyer", then_send_sub: "Il part dans le circuit",
    then_keep: "Garder en brouillon", then_keep_sub: "Votre cellule seule le lit",
    save_send: "Envoyer", save_keep: "Enregistrer",
    circuit: "Circuit", length: "Longueur", signs: "{n} signes",
    hint: "Envoyé, le texte ne se modifie plus sans être repris.",
  },
  give_back: {
    title: "Renvoyer le communiqué", eyebrow: "Retour à la Cellule communication", step: "Ce qu'il faut changer",
    note: "Votre demande", ph: "Exemple : retirez le nom du village, la route n'est pas encore sûre", submit: "Renvoyer",
    hint: "La Cellule communication lit ce motif, puis le texte refait tout le chemin.",
  },
  issue: {
    title: "Noter la diffusion", eyebrow: "Approuvé par le Wali", step_copy: "Prendre le texte", step_copy_hint: "IRIS n'écrit pas à la presse : copiez le texte approuvé et envoyez-le.",
    step_out: "Par où il est sorti", submit: "Noter la diffusion", hint: "Diffusé, il ne se modifie plus. Une erreur se corrige par un rectificatif.",
  },
  drop: { title: "Abandonner le brouillon", eyebrow: "Il reste au registre", step: "Pourquoi", note: "Raison", ph: "Exemple : fondu dans le communiqué suivant", submit: "Abandonner" },

  panel: "Communiqués de presse",
  panel_all: "Tous les communiqués",
  panel_empty: "Aucun communiqué sur cette opération.",

  decision: { check: "Communiqué à vérifier, de {name}", approve: "Communiqué à approuver, de {name}", issue: "Approuvé par {name}, à diffuser", edit: "Renvoyé par {name}, à reprendre" },
  read: "Lire",
  notice: {
    check: "Communiqué à vérifier, de {name}", approval: "Communiqué à approuver, de {name}", approved: "Communiqué approuvé par {name}, à diffuser",
    returned: "Communiqué renvoyé par {name}", out: "Communiqué diffusé par {name}",
  },
};

export type CommuniquesDict = typeof COMMUNIQUES_FR;
