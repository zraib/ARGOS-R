// IRIS — chaînes de l'aire « pilotage » (accueil d'Opérations, étapes,
// opération suivie, ADR 0089), français (fr). Référence du type : une clé
// ajoutée ici doit l'être aussi dans pilotage.en.ts et pilotage.ar.ts.

export const PILOTAGE_FR = {
  tabs: { label: "Vues de la section", operations: "Opérations", command: "Dispositif", ahead: "Ce qui vient", national: "Bilan national" },
  band: {
    mine_none: "Aucun geste n'est attendu de votre part.",
    mine_one: "Un geste est attendu de votre part.",
    mine_many: "{n} gestes sont attendus de votre part.",
    open: "En cours",
    critical: "Critiques",
    engaged: "Unités engagées",
    engaged_seen: "Unités que vous voyez",
    on_site: "Sur zone",
    rail: "Opérations par étape",
  },
  /** Les cinq étapes d'une opération. */
  stages: { alert: "Alerte", command: "Dispositif", engage: "Engagement", conduct: "Conduite", close: "Clôture" },
  stage_at: "Étape {n} sur {total} : {stage}",
  /** Un compte civil ne voit pas les moyens militaires : au-delà de cette étape, on ne lui dit rien plutôt qu'une chose fausse. */
  stage_unseen: "{stage}, suite non visible",
  /** Ce qu'une opération attend, et de qui. */
  next: {
    calm: "Conduite en cours, rien n'est en attente.",
    led: "Le PC FAR conduit l'opération.",
    what: {
      closure: "Valider la clôture proposée",
      end: "Mettre fin au PC FAR, comme proposé",
      dissolve: "Mettre fin au PC FAR, l'opération est close",
      activate: "Activer un PC FAR",
      far_chief: "Désigner un chef au PC FAR",
      tactical: "Installer un PC tactique",
      pct_chief: "Désigner un chef au PC tactique",
      units: "Affecter des unités",
      units_civil: "Voir s'il faut des unités civiles",
      answer: "Obtenir la réponse des unités alertées",
      point: "Écrire le point de situation",
    },
    who: {
      closure: "COIA, état-major général ou Ministère de l'Intérieur",
      end: "COIA",
      dissolve: "COIA",
      activate: "COIA",
      far_chief: "COIA",
      tactical: "PC FAR",
      pct_chief: "COIA ou chef du PC FAR",
      units: "COIA, PC FAR ou PC opérationnel",
      units_civil: "PC opérationnel",
      answer: "Responsables d'unité",
      point: "PC FAR",
    },
    do_units: "Affecter",
    do_answer: "Voir les ordres",
    do_point: "Écrire",
    do_named: "{action} : {name}",
  },
  list: {
    label: "Opérations en cours",
    map: "Carte des opérations",
    open_map: "Ouvrir la carte",
    show: "Voir sur la carte",
    show_named: "Voir sur la carte : {name}",
    units: "Unités : {n}, dont {site} sur zone",
    units_seen: "Unités que vous voyez : {n}, dont {site} sur zone",
    units_unseen: "Aucune unité civile engagée",
  },
  /** L'opération suivie : les écrans de la section ne montrent qu'elle. */
  follow: {
    label: "Opération suivie",
    all: "Toutes les opérations",
    closed: "Opérations closes",
    nothing: "Rien ici pour « {name} ».",
    clear: "Revenir à toutes les opérations",
    follow: "Suivre",
    followed: "Suivie",
    hint: "Les écrans de la section ne montrent plus que cette opération",
  },
};

export type PilotageDict = typeof PILOTAGE_FR;
