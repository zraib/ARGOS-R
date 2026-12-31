# ADR 0078 — Relever un officier, et le remplacer du même geste

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0042](0042-qui-fait-quoi-dispositif-signalements-cloture.md),
  [0059](0059-une-seule-fenetre-d-ajout-et-de-modification.md),
  [0062](0062-chaque-pas-previent-le-suivant.md)

## Contexte

Un robot a cliqué chaque bouton de chaque écran, compte par compte. Il a montré :

- « Retirer », à côté du nom d'un officier, le retirait au premier clic. Le chef d'un PC
  FAR perdait son opération de vue, et le PC restait sans chef ;
- personne n'en était averti : ni l'officier retiré, ni celui qu'on désignait ensuite,
  ni leur chef ;
- une opération que ce PC FAR conduit en plus de la sienne montrait encore l'ancien chef ;
- la fiche restait ouverte chez l'officier retiré, avec un bouton « Réessayer » qui ne
  pouvait rien rendre.

## Décision

**Retirer a sa fenêtre.** Elle dit les opérations que l'officier ne verra plus, et propose
ceux qui peuvent prendre sa place. Sans remplaçant, elle prévient que la fonction reste à
pourvoir, ou que le PC n'a plus de chef.

**Le remplaçant prend la fonction du même geste**, dans le même PC. Tout est vérifié
avant : un remplaçant refusé ne laisse pas le poste vide.

**Chacun est prévenu.** L'officier désigné lit sa fonction ; celui qu'on retire, qui l'a
fait ; leur chef, qui arrive et quelle fonction se libère. Quand c'est le chef qui change,
tout son PC l'apprend. Un officier appelé sur une autre opération laisse une fonction à
pourvoir : le chef qu'il quitte le sait aussi.

**Un PC FAR a une seule composition**, montrée sur toutes les opérations qu'il conduit.

**Une opération qu'on ne suit plus quitte l'écran.** Une relecture qui échoue garde la
fiche affichée ; une relecture refusée la ferme.

Dans le même passage :

- le tableau ORSEC a un vrai grand écran : le tableau seul, agrandi, sans menus ni saisie.
  « Mode grand écran » basculait le plein écran du navigateur, où IRIS s'ouvre déjà ;
- « Relancer » disparaît pendant les dix minutes où le serveur refuserait
  ([ADR 0075](0075-relancer-celui-qui-se-tait.md)), et la liste dit à partir de quand il
  revient ;
- la fiche d'une unité ne demande plus les bons de travail quand le compte ne les lit pas.

## Conséquences

- `DELETE /api/incidents/:id/deployments/:matricule` accepte `successor`.
- L'alerte du dispositif a quatre pas de plus (`designated`, `relieved`, `joined`, `left`)
  et dit la fonction (`seat`).
- Un retard rend `reminder.againAt`.

## Alternatives écartées

- **Interdire de retirer un chef sans remplaçant.** Le COIA peut avoir à le faire tout de
  suite et désigner ensuite ; la fenêtre le prévient.
- **Une simple question « Êtes-vous sûr ? ».** On y répond sans lire. La fenêtre montre ce
  qui change et offre le geste qui manque.
