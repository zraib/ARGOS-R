# ADR 0071 — Cocher une unité sur la fiche, c'est lui donner l'ordre

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Amende** : [0046](0046-un-ordre-militaire-ne-se-refuse-pas.md)
- **Suite de** : [0007](0007-missions-boucle-fermee.md),
  [0061](0061-une-operation-se-referme-sans-rien-oublier.md)

## Contexte

Une unité entrait dans une opération par deux portes, et elles ne menaient pas
au même endroit.

- **L'ordre** prévenait son responsable, l'enlevait de l'incident qu'elle
  servait et suivait sa réponse. La fiche de l'incident ne la nommait pas : le
  calcul de risque la comptait absente, et on ne pouvait pas lui confier un
  barrage de cette opération.
- **La case cochée** à la déclaration, ou en corrigeant la fiche, la disait
  « déployée » sans que personne ne le lui dise. Elle restait sur la fiche de
  l'autre incident : une unité, deux opérations. Décochée, elle restait
  « déployée », nulle part.

Le jeu de démonstration le montrait : cinq unités servaient deux incidents en
cours.

## Décision

**La fiche nomme exactement les unités que l'opération tient.** Une seule liste,
quelle que soit la porte :

| Geste | Suite |
| --- | --- |
| Cocher une unité, à la déclaration, sur la fiche ou sur un sous-incident | Son ordre part. Elle quitte l'incident qu'elle servait, et celui qui l'y avait affectée est prévenu |
| La décocher | Son ordre s'annule, ses tâches avec lui. Elle redevient disponible |
| L'affecter par un ordre, depuis la répartition ou l'opération | La fiche la nomme |
| L'ordre finit : refusé, accompli, annulé | La fiche ne la nomme plus |
| Clore l'opération | La fiche garde celles qui l'ont servie |

**La même règle décide des deux côtés.** Cocher demande le droit d'affecter cette
unité (ADR 0044) et de disposer d'elle là où elle sert (ADR 0046) ; décocher, de
disposer d'elle ici. Tout est vérifié avant le premier geste : un refus (409) ne
change rien, ni la liste, ni le titre corrigé en même temps.

**L'écran le dit avant le clic.** Sous chaque unité, l'incident qu'elle quittera.
Tenue par un niveau au-dessus, elle ne se coche pas, et la ligne dit pourquoi. La
suggestion va à la plus proche des unités libres.

**Corriger une fiche ne défait pas ce qui s'est passé pendant la saisie.** La
fenêtre envoie ce que l'opérateur a changé, porté sur la liste du moment : une
unité affectée entre-temps par un ordre y reste. Une liste vidée part vide ;
avant, la dernière unité ne se retirait jamais.

**Un sous-incident retiré laisse ses unités à l'opération.** L'aléa est fini, pas
leur mission.

## Conséquences

- Le domaine ignore toujours les ordres : le module `missions` s'inscrit auprès
  d'`AssignmentsService`, comme il le fait pour la clôture.
- La posture ne suit plus la fiche, seulement l'ordre : une unité cochée est
  « en alerte » dès l'ordre reçu ([ADR 0074](0074-un-ordre-recu-met-en-alerte.md)),
  « déployée » quand elle part.
- Au démarrage, un ordre ouvert d'avant cet ADR inscrit son unité sur la fiche.
- Une unité nommée sans ordre n'existe plus que dans des données plus anciennes
  et dans le jeu de démonstration : la règle de l'ADR 0068 dit qui en dispose.
- Jeu de démonstration v20 : une unité, un incident. Le glissement d'Al Hoceïma
  et la tempête de Tanger Med attendent des moyens.
