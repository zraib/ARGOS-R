# ADR 0084 — Un plan déclenché fait agir

**Statut** : accepté. Complète les ADR 0018 (tableau ORSEC) et 0020 (registre des
plans), et prolonge l'ADR 0061 (une opération se referme sans rien oublier).

## Contexte

Le registre tenait des plans, mais un plan n'y était qu'un nom, un type libre et
une zone libre. Le déclencher écrivait une ligne dans la main courante et changeait
une couleur : personne n'était prévenu, rien n'était à faire, et la station ne
pouvait pas dire quel aléa ni quelle région il couvrait. Un plan déclenché pour une
opération close restait déclenché pour toujours.

Le tableau ORSEC, lui, montrait des listes : l'organigramme en lignes, des chiffres
déjà lus ailleurs, et chaque action de plan inscrite sous le titre « Plan levé ».

## Décision

**Un plan dit trois choses, et la station s'en sert.**

1. **Ce qu'il couvre** : des aléas pris dans une liste (les sept de la vigilance,
   NRBC et épidémie ; aucun pour un plan de soutien) et des régions, ou tout le
   pays. Le lieu reste un texte libre qui précise.
2. **Ce qu'il fait faire** : des actions, chacune confiée à une fonction du
   dispositif et tenue dans un délai compté depuis le déclenchement.
3. **Jusqu'à quand il est bon** : une date de révision.

**Sans action ni territoire, un plan n'entre pas en vigueur** : le déclencher ne
ferait rien. Mettre en vigueur et rédiger sont deux droits différents
(`plans:archive` et `plans:create`), et un compte de région ne décide que des plans
de sa région ; un plan national se décide au niveau national.

**Déclencher fait agir.** Un plan se déclenche pour une opération ouverte de son
territoire, ou à titre préventif. Chaque fonction qui a une action reçoit un avis
avec le nombre d'actions à sa charge ; l'opération l'apprend par son fil ; la main
courante ORSEC l'inscrit. Chacun coche ses actions ; ceux qui tiennent la main
courante peuvent cocher pour un autre, parce qu'un compte rendu arrive aussi par
radio. Une action cochée par erreur se décoche, et la main courante garde les deux.
Une action immédiate n'est dite en retard qu'au bout d'un quart d'heure.

**Une opération qui se ferme lève ses plans**, de même qu'un incident supprimé. La
fenêtre de clôture le dit avant la signature, avec les autres moyens qui prennent
fin ; ceux dont une action n'est plus attendue sont prévenus.

**Qui commande se lit en schéma.** Une fonction de l'organigramme porte son échelon
(COIA, PC FAR, PC tactique, Ministère de l'Intérieur, Wali, PC opérationnel). Le
tableau ORSEC les range en deux chaînes, militaire et civile, avec ce que chaque
échelon tient en ce moment : PC FAR demandés, opérations sans PC tactique, clôtures
à valider. Un échelon sans titulaire se voit.

Route nouvelle : `POST /plans/:id/actions/:actionId` (`plans:view`, puis la règle
« qui peut cocher » tenue par le service).

## Les écrans

- **Plans** : le schéma « de la rédaction au déclenchement » avec ceux qui y
  agissent, les plans déclenchés et leurs actions, la charge par fonction, la
  matrice régions et aléas confrontée à la vigilance (ADR 0083), ce qui est à
  reprendre, puis le registre. Chaque trou de la matrice ouvre un plan prérempli.
- **Tableau ORSEC** : l'alerte et le plan ORSEC, qui commande, les plans
  déclenchés, ce qu'il reste de marge, la main courante par jour, le bilan par
  opération, la permanence. En grand écran, il se lit et ne propose aucun geste.
- **Fiche d'une opération** : les plans déclenchés pour elle, ceux qui sont prêts
  pour son aléa dans sa région, ou qu'il n'y en a aucun.

## Conséquences

- Les plans inscrits avant gardent leur nom et leur texte. Leurs aléas et leurs
  régions sont relus dans l'ancien type, l'ancienne zone et le nom ; ceux que rien
  ne permet de situer demandent un territoire avant d'entrer en vigueur.
- Un plan en vigueur sans action le reste, mais la page le signale « à reprendre ».
- Un plan ne sert qu'une opération à la fois. Deux crises au même moment demandent
  deux plans : c'est ce que fait déjà un registre papier.
- Un exercice part avec les mêmes plans, aucun déclenché (ADR 0060).

## Alternatives écartées

- **Déclencher un plan tout seul quand la vigilance passe au rouge** : déclencher
  est une décision, prise par un nom et à une heure.
- **Donner un ordre à une unité depuis le plan** : un ordre a déjà son chemin et ses
  règles (ADR 0071). Le plan dit à une fonction ce qu'elle doit obtenir.
- **Un type de plan en texte libre** : deux plans de crue pouvaient s'appeler
  « Risque » et « Inondation », et rien ne les comparait à la vigilance.
