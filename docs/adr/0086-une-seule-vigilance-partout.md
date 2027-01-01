# ADR 0086 — Une seule vigilance partout

**Statut** : accepté. Remplace la partie « prévisions » de l'ADR 0017, prolonge
l'ADR 0083.

## Contexte

Depuis l'ADR 0083, la section Anticipation mesure ce qui s'annonce : une valeur lue,
un seuil publié, un lieu, un jour. Trois autres moteurs disaient encore l'avenir
ailleurs dans la plateforme, chacun à sa façon :

- les « prédictions de risques » du serveur, notées sur cent, avec une probabilité
  tirée de cette note ;
- la « conscience situationnelle » de la Situation nationale, rédigée en continu par
  le modèle de langage, ou par des règles quand il se taisait ;
- l'« évolution » de chaque incident, calculée dans le navigateur à partir de poids
  choisis à la main.

Un même jour, l'écran des prévisions pouvait donc être au vert et l'incident d'à côté
à « 82 % de risque d'aggravation ». Aucun de ces chiffres ne venait d'une mesure, et
personne n'aurait su dire pourquoi 82 et non 40.

## Décision

**Il n'y a qu'une vigilance, et tout le monde la lit.** Les trois moteurs sont
retirés, avec leurs routes (`/dashboard/risk`, `/forecasts/*`).

| Où | Ce qu'on lit maintenant |
| --- | --- |
| Registre des incidents | l'aléa le plus grave annoncé au lieu de chaque opération, et son premier jour |
| Fiche d'une opération | tous les aléas de sa province sur sept jours, ceux qui la compliquent en tête |
| Situation nationale, « Ce qui vient » | les opérations en cours face à la semaine, les manques de leurs régions, les capacités à vingt-quatre heures |
| Copilot | « ce qui s'annonce », pour le pays ou pour un lieu, avec la mesure, le jour et les manques |

**Croiser, sans noter.** Une opération a un lieu et une nature. Le lieu donne la
province ; la nature dit quels aléas la compliquent (le vent sur un feu ou un nuage
toxique, la pluie sur un glissement de terrain). Cette table est courte, lisible
(`lib/anticipation/ahead.ts`), et n'ajoute aucun chiffre.

**Le Copilot lit ce que le compte lit.** Il reçoit la vigilance sous les mêmes droits
que l'écran (`watchReader`), moyens et plans compris. Un compte qui ne la lit pas
obtient une phrase qui le dit, pas une prévision.

**Une source muette se dit.** « Sans donnée » n'est jamais rendu comme « calme », ni à
l'écran ni par le Copilot.

**Le modèle de langage ne tourne plus que sur demande.** Plus de calcul de fond : la
priorité donnée aux opérateurs (ADR 0017) n'a plus d'objet.

## Conséquences

- Plus de synthèse écrite en continu sur la Situation nationale. Qui en veut une la
  demande au Copilot, qui répond avec les mêmes données.
- Une station sans modèle de langage ne perd rien de ce qui s'annonce.
- Les responsables d'entité ne lisent pas la vigilance : ils n'ont ni la colonne ni le
  panneau.
- « La zone la plus exposée » compte les incidents critiques en cours, puis les autres.
  Deux nombres, pas une note.
- Une pastille du Copilot (« Quelle zone présente le plus grand niveau de risque ? »)
  tombait sur les salutations. Un test suit maintenant chaque question proposée.

## Alternatives écartées

- **Garder les notes en les étiquetant « estimation »** : une estimation se vérifie.
  Celles-ci ne se comparaient à rien.
- **Apprendre l'évolution d'un incident sur l'historique** : quelques dizaines
  d'opérations par an, de natures très différentes, ne suffisent pas. À reprendre
  quand la station aura des années de données.
- **Confier la synthèse au seul modèle** : il l'écrivait toutes les quelques minutes
  pour tous les postes, que quelqu'un la lise ou non.
