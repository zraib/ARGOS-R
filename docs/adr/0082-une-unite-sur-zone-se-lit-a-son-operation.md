# ADR 0082 — Une unité arrivée sur zone se lit à son opération

**Statut** : accepté

## Contexte

Une unité pouvait se dire « sur zone » depuis des heures : la carte la montrait
toujours à sa garnison, reliée à l'incident par un trait vert qui disait aussi
bien « en route » que « arrivée ». Ses distances partaient de la garnison : le
risque d'un incident comptait loin une unité qui y travaillait, et les
simulations de feu et de crue la mettaient hors de danger.

## Décision

- **Sur la carte**, le repère d'une unité arrivée se range autour de celui de
  son opération (huit places, puis un cercle plus large), sans trait. La fiche
  de l'unité dit « Sur zone » et l'incident ; « voir sur la carte » y mène.
- **Le trait** ne dit plus qu'une chose : l'ordre court et l'unité n'y est pas
  encore. La légende écrit « En route » pour le vert.
- **Toute distance** part de là où est l'unité : Répartition, affecteur d'Opsnet,
  risque d'évolution d'un incident, lieux touchés par un feu ou une crue.
- **La garnison revient** quand l'ordre se termine ; la fiche garde la ville de
  rattachement de l'unité.

## Conséquences

- La position est celle de l'incident, pas une mesure : une unité équipée d'un
  traceur garde son repère mesuré, dans la couche des traceurs.
- Un compte ne voit ainsi placées que les unités dont il lit l'ordre ; les autres
  restent à leur garnison, comme avant.

## Alternatives écartées

- **Changer la position enregistrée de l'unité** : sa garnison serait perdue, et
  il faudrait la rétablir à chaque fin d'ordre.
- **Empiler les repères sur l'incident** : illisible dès la deuxième unité.
