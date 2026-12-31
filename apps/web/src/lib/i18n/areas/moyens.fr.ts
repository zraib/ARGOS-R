// IRIS — chaînes de l'aire « moyens », français (fr). Référence du type : une
// clé ajoutée ici doit l'être aussi dans moyens.en.ts et moyens.ar.ts.
//
// Militaire ou civil : la marque d'un moyen, le partage avec les civils d'un
// incident, et les demandes que les deux côtés s'adressent (ADR 0041).

export const MOYENS_FR = {
  side: { military: "Militaire", civil: "Civil" },
  side_held: "Tenu par",
  side_held_military: "Des militaires",
  side_held_military_sub: "Caché aux comptes civils tant que le PC FAR ne le partage pas",
  side_held_civil: "Des civils",
  side_held_civil_sub: "Vu de tous ceux qui collaborent sur l'incident",
  side_fact: "Côté",
  /** Le badge du compte, à côté de son rôle. */
  account_civil: "Collaborateur civil",
  account_civil_hint: "Des moyens militaires, ce compte voit seulement ceux que le PC FAR partage avec lui.",
  /** À la place du nom d'une unité que le lecteur ne voit pas. */
  hidden_unit: "Moyen militaire",

  share: {
    title: "Partage avec les civils",
    hint: "Le Wali, le PC opérationnel et le Ministère de l'Intérieur ne voient un moyen militaire de cet incident que si vous le partagez ici.",
    count: "Partagés : {n} sur {total}",
    empty: "Aucun moyen militaire ne sert cet incident.",
    on: "Vu des civils",
    off: "Caché aux civils",
    toggle: "Partager {nom} avec les civils",
    all: "Tout partager",
    clear: "Tout cacher",
    done: "{nom} est maintenant vu des civils.",
    undone: "{nom} est de nouveau caché aux civils.",
    done_all: "Les civils voient tous les moyens militaires de cet incident.",
    undone_all: "Les civils ne voient plus aucun moyen militaire de cet incident.",
    failed: "Le partage n'a pas été enregistré. Réessayez.",
    left: "Ne sert plus l'incident",
    other: "Partager un autre lieu militaire des environs",
    other_pick: "Choisir un lieu…",
    kinds: {
      unit: "Unité",
      hospital: "Hôpital",
      field_hospital: "Hôpital de campagne",
      morgue: "Morgue",
      shelter: "Abri",
    },
  },
  /** Sous les moyens engagés, pour un compte civil. */
  civil_view: "Vous voyez les moyens civils, et les moyens militaires que le PC FAR partage avec vous.",

  request: {
    to: "À qui demandez-vous ?",
    to_fact: "Demandé",
    to_military: "Au PC FAR",
    to_military_sub: "Un moyen militaire. Le COIA reçoit aussi la demande.",
    to_civil: "Au PC opérationnel",
    to_civil_sub: "Un moyen civil : Protection civile, Sûreté nationale, Forces auxiliaires.",
    to_civil_own_sub: "Un moyen civil de plus, pour votre propre file.",
    from_civil: "Demande du PC opérationnel",
    from_military: "Demande des militaires",
    sent_military: "Adressé au PC FAR",
    sent_civil: "Adressé au PC opérationnel",
    refuse: "Refuser la demande",
    refuse_title: "Refuser la demande {id}",
    refuse_hint: "La demande quitte la file. Celui qui l'a faite reçoit votre motif aussitôt.",
    refuse_reason: "Motif du refus (obligatoire)",
    refuse_reason_ph: "Moyen déjà engagé ailleurs, délai trop long…",
    refused: "Demande {id} refusée",
    /** Une unité de la Gendarmerie Royale : on lui adresse une demande, pas un ordre. */
    ask: "Demander",
    ask_named: "Demander {nom}",
    ask_confirm: "Adresser la demande",
    ask_title: "Demander un moyen à la Gendarmerie Royale",
    ask_note: "La Gendarmerie Royale garde sa propre hiérarchie : elle reçoit une demande, qu'elle accepte ou refuse.",
    asked_toast: "Demande adressée à {unit} pour {incident}",
  },
  /** Qui affecte quoi, dit à celui qui ne peut pas. */
  assign: {
    both: "Le COIA, le PC FAR et la Place d'Armes affectent les unités militaires, le PC opérationnel les unités civiles. Inscrivez un besoin : il leur parvient aussitôt.",
    military: "Unité militaire : le COIA, le PC FAR ou la Place d'Armes de sa région l'affecte.",
    region: "Unité d'une autre région : le COIA ou le PC FAR l'affecte.",
    civil: "Unité civile : le PC opérationnel l'affecte.",
  },

  notice: {
    requested_civil: "Le PC opérationnel demande un moyen",
    requested_military: "Les militaires demandent un moyen",
    served: "Demande servie : {detail}",
    refused: "Demande refusée : {detail}",
    open: "Ouvrir la demande",
  },
};

export type MoyensDict = typeof MOYENS_FR;
