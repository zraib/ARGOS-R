# ADR 0059 — Une seule fenêtre pour ajouter et modifier

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0033](0033-corps-des-unites-et-console-des-reseaux.md), [ADR 0034](0034-fenetres-de-creation-unifiees-et-morgues-en-console.md)

## Contexte

Ajouter une unité, un hôpital ou un abri se fait dans une fenêtre à étapes, avec un aperçu de ce qui sera
enregistré et la liste de ce qui manque. Partout ailleurs, chaque écran avait la sienne : un assistant en
plusieurs pages pour déclarer un incident, des formulaires plats, des confirmations du navigateur, des champs
qui ne disaient leur erreur qu'après l'envoi. Le commandement a demandé que toute fenêtre d'ajout ou de
modification, sur n'importe quel écran, suive celles d'une unité, d'un hôpital et d'un abri.

## Décision

**Écrire se fait dans `ComposerModal`, lire se fait dans `RecordModal`.** Les deux ont la même
composition : à gauche ce qu'on remplit ou ce qu'on lit, à droite l'essentiel de la fiche puis le geste.

- **Le bouton dit pourquoi il attend.** Il reste éteint tant que la liste « Avant d'enregistrer » n'est pas
  complète. Une modification sans changement ne s'enregistre pas, et une valeur changée se lit à côté de
  l'ancienne.
- **Un geste a sa fenêtre.** Modifier, retirer, déclencher, réinitialiser un code : la nouvelle fenêtre
  remplace celle d'où elle part. Aucune ne s'ouvre à l'intérieur d'une autre.
- **Retirer nomme ce qui disparaît**, et demande de recopier le numéro quand rien ne le rendra (un incident).
- **Un refus du serveur s'écrit au-dessus du bouton**, et la saisie reste.
- **La déclaration d'un incident tient sur une page.** L'assistant à étapes cachait ce qui manquait.
- **`Modal` nue est réservée** aux fenêtres qui n'écrivent pas une fiche : tables de travail plein cadre,
  carte de placement, message à accuser, panneaux d'aide. La liste est tenue par un test
  (`components/console/windows.test.ts`) : une fenêtre de plus demande d'y être justifiée.

## Conséquences

- Les champs communs (`TextField`, `AreaField`, `SelectField`) portent l'étiquette, l'aide et l'erreur ; un
  écran n'écrit plus les siens.
- Le moyen équipé d'un traceur et son opération peuvent être retirés : vider le champ ne faisait rien. L'API
  accepte `null` sur `PATCH /tracking/trackers/{id}`.
- Une unité équipée d'un traceur se choisit par son nom, plus par son identifiant.
