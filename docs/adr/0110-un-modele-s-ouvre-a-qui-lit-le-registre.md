# ADR 0110 — Un modèle s'ouvre à qui lit le registre

**Statut** : accepté. Clôt la refonte de la section Simulation ouverte par
l'ADR 0100 : c'est ce que l'audit de la section, rôle par rôle et langue par
langue, a fait changer. Précise les ADR 0040 (chaque rôle voit ce que le
serveur lui sert), 0102 (le feu) et 0103 (la crue).

## Contexte

Une fois les neuf chantiers de la section fusionnés (ADR 0100 à 0109), chaque
écran a été rouvert comme le ferait chacun des 27 rôles, sur la version de
production et sous sa vraie politique de sécurité : les onze écrans de la
section, puis chaque lien qu'ils montrent. Même passage en anglais et en arabe,
à la recherche des textes restés en français.

Aucun écran ne tombait, aucun lien ne menait à un écran fermé, aucune erreur
n'était écrite. Mais quatre choses ne tenaient pas debout :

- **Les responsables d'entité ouvraient quatre simulateurs qui ne menaient
  nulle part** (six rôles sur sept : le responsable d'un parc n'a pas la carte). Le feu, la crue, le séisme et le tsunami se calculent dans le
  navigateur : aucune route du serveur ne les garde, ils suivaient donc la seule
  carte. Un responsable d'hôpital, d'abri ou d'unité, qui ne lit pas le registre
  des scénarios, pouvait lancer un calcul, mais ni relire l'hypothèse d'une
  fiche, ni garder le résultat, ni le mettre à l'épreuve des moyens. Le panache,
  lui, était déjà fermé à ces rôles : son calcul passe par le serveur.
- **L'accueil de la section se trompait de raison.** Une carte fermée à un rôle
  disait « La carte opérationnelle est désactivée » alors que la carte était
  ouverte, ou « Module désactivé par l'administration » alors qu'aucun module
  n'était coupé.
- **Le feu et la crue ne voyaient pas la même mer.** Le feu tenait pour de l'eau
  toute cellule à l'altitude zéro. Le relief donne zéro à la mer, mais aussi à
  des cuvettes de plaine basse (le Gharb en compte plus de cent, à vingt
  kilomètres du rivage) : un feu s'y arrêtait sans raison. La crue avait déjà
  réglé la question (ADR 0103).
- **En arabe, l'heure écoulée s'écrivait « t + 6 س 00 »** : une lettre latine en
  tête d'un texte arabe, que le sens de lecture renvoyait au mauvais bout.

## Décision

**Un modèle calculé au poste s'ouvre à qui lit le registre des scénarios.**

- Le feu, la crue, le séisme et le tsunami demandent `scenarios:view`, en plus
  de la carte. Le registre est l'endroit où vivent leurs hypothèses et leurs
  résultats : qui ne le lit pas n'a pas de modèle à ouvrir. Le panache garde
  `nrbc:view` et le trafic aérien `aviation:view`, que le serveur exige déjà.
- **L'accueil de la section suit la même règle.** Un compte qui ne lit pas le
  registre arrive droit sur les exercices, comme le faisait déjà un compte sans
  la carte. Pour les sept responsables d'entité, la section Simulation est le
  mode exercice : c'est là qu'ils ont un rôle à tenir.
- Le chiffre « Incidents simulables » de la fenêtre des sections n'est montré
  qu'à ces mêmes comptes : il ne dit rien à qui n'ouvre aucun modèle.
- Rien n'est retiré pour de bon : l'administration ouvre le registre à un rôle
  dans la matrice des rôles, et les modèles s'ouvrent avec lui.

**Une carte fermée dit la vraie raison.** `closureOf` (`lib/nav.ts`) distingue
trois cas : la carte opérationnelle est coupée pour tous, le module est coupé
pour tous, ou l'écran n'est pas ouvert à ce rôle (écran réservé, permission de
lecture absente, matrice du rôle). L'accueil de la section lit cette raison.

**Le feu reconnaît la mer comme la crue** : une nappe d'un seul tenant, à
l'altitude zéro ou dessous, d'au moins 1 km² (`seaMask`, ADR 0103). Une cuvette
isolée à zéro est un sol comme un autre : elle brûle.

**L'heure écoulée s'écrit « ز + 6 س 00 » en arabe**, au lecteur des modèles
comme dans la liste des points atteints, ainsi que le faisait déjà le tsunami.

## Ce qui a été vérifié

- Les 27 rôles, un par un, sur les onze écrans de la section et chaque lien
  qu'ils montrent : aucun écran en erreur, aucune entrée de menu ni aucun lien
  vers un écran fermé. Repassé sur la version corrigée pour les sept
  responsables d'entité : la section s'ouvre sur les exercices, seul écran de
  leur menu.
- Dix-sept écrans et fiches en anglais et en arabe : il ne reste en français
  que des données (noms de lieux, d'hôpitaux et de scénarios, leçons, textes de
  conduite des fiches de substances).
- Un feu allumé à quelques kilomètres de la Méditerranée s'arrête au rivage ; un
  test tient qu'une cuvette à zéro au milieu des terres brûle, et qu'un bras de
  mer étroit arrête toujours le feu.
- 1 720 tests du poste, dont trois nouveaux : la règle d'ouverture, la raison
  de fermeture, la cuvette qui brûle.

## Limites

- **Les textes de conduite des fiches de substances ne sont qu'en français.**
  Le nom de la substance est traduit ; la protection, les premiers secours et
  les réactions ne le sont pas. Ce sont des consignes de sécurité : leur
  traduction demande une relecture par quelqu'un du métier.
- Les noms de régions, de lieux et d'établissements sont ceux du référentiel,
  en français, dans les trois langues.
- Sur la carte, le type d'un hôpital militaire reste en français dans
  l'étiquette lue par les lecteurs d'écran, en anglais comme en arabe. La carte
  opérationnelle porte ce texte : signalé à qui la tient.

## Écarté

- **Laisser les quatre simulateurs ouverts à tous.** Un calcul qu'on ne peut ni
  relire ni garder n'est pas un outil : c'est un écran de plus, sans suite.
- **Une permission propre aux simulateurs.** Elle ne garderait aucune route du
  serveur, puisque ces modèles n'en appellent pas : ce serait un droit qui ne
  protège rien, à tenir à jour dans deux matrices.
- **Garder l'accueil pour tous, cartes fermées.** Pour un responsable d'entité,
  huit entrées fermées sur neuf : une page qui ne dit que ce qu'on n'a pas.
