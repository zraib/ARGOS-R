# ADR 0081 — La recommandation suit la nature du besoin et part d'où est l'unité

**Statut** : accepté

## Contexte

Une fois les unités de la démonstration sous leurs ordres (ADR 0080), l'écran
Répartition a montré ce que ses conseils valaient :

- pour des groupes électrogènes au PC d'Amizmiz, il réclamait du sauvetage, du
  génie et du médical : le profil du **séisme**, pas celui du besoin ;
- la « meilleure option » pouvait ne couvrir **aucune** capacité demandée ;
- une unité déjà sur place était conseillée, avec trois heures de route depuis
  sa garnison, alors que le serveur refuse de l'y envoyer une seconde fois ;
- la carte ne traçait que les ordres donnés ou reçus par le compte : le PC
  tactique, qui met les unités en œuvre, n'en voyait aucun.

## Décision

- **La nature du besoin dit les capacités** : vivres et matériel, places d'abri :
  logistique et eau ; moyens médicaux : médical ; évacuation sanitaire : médical
  et aéroporté. Un besoin d'« unités », ou un incident choisi, garde le profil du
  type d'incident. Soigner ou évacuer sous contamination garde la capacité NRBC.
- **Une unité qui ne couvre rien de ce qui est demandé n'est jamais conseillée**
  et passe après celles qui couvrent quelque chose.
- **Une unité déjà sur l'opération** ferme la liste, sans trajet ni note : une
  tâche lui suffit, sans nouvel ordre.
- **Une unité arrivée sur zone part de là**, plus de sa garnison ; la ligne dit
  sur quelle opération elle est.
- **La carte trace tous les ordres que le compte lit**, les siens ou non.

## Conséquences

- Il arrive qu'aucune unité ne soit conseillée ; l'écran le dit, et la demande se
  transmet au-dessus.
- La copie du classement que lit l'assistant (`assistant/copilot/reco.ts`)
  suit la même règle.

## Alternatives écartées

- **Cacher les unités sans la capacité demandée** : celui qui affecte peut avoir
  une raison que la fiche ne dit pas ; elles restent engageables, en fin de liste.
- **Un trajet calculé depuis la dernière position d'un traceur** : à reprendre
  quand les unités en portent ; la carte la montre déjà.
