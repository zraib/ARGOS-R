# ADR 0097 — Un PC sans chef se dit, et la carte ne montre rien de simulé sans le dire

**Statut** : accepté. Complète les ADR 0078 (relever un officier), 0089 (les étapes d'une
opération) et 0101 (le tsunami).

## Contexte

Un officier ne sert qu'une opération. Le désigner ailleurs le retire de celle qu'il conduisait, et
la fenêtre le dit à celui qui désigne. Mais l'opération quittée, elle, ne le disait à personne : le
séisme d'Al Haouz, son chef du PC FAR parti conduire une mission, affichait « Conduite en cours,
rien n'est en attente ». Or sans chef, rien ne se valide ni ne se propose.

Une équipe pouvait aussi être envoyée là où aucun PC tactique n'est installé. Elle quittait alors
son poste pour n'en tenir aucun.

Enfin, la carte des opérations dessinait pour tous, au large de Cadix, la faille proposée par
défaut dans le simulateur de tsunami. Personne n'avait rien simulé, et rien ne disait ce que
c'était.

## Décision

**Un PC sans chef passe avant le reste.** L'opération attend alors « Désigner un chef au PC FAR »,
puis « Désigner un chef au PC tactique ». Le bouton ouvre la fenêtre de désignation, la fonction
déjà choisie. Il paraît à qui peut désigner : le COIA pour les deux, le chef du PC FAR pour un PC
tactique. L'étape « Dispositif » n'est plus acquise tant que la place est vide. Un PC FAR venu
d'une autre opération se complète là-bas : c'est là que le manque s'affiche.

**Une équipe rejoint un PC tactique installé.** Sous un PC FAR qui n'en a installé aucun, l'envoi
est refusé, et l'officier garde son opération. Un chef, lui, installe son PC en arrivant.

**Ce qu'on règle dans un simulateur ne se voit que là.** La faille, le point d'allumage et le point
de crue ne se dessinent que sur les écrans de Simulation. Un calcul, lui, reste visible partout,
avec sa mention et de quoi l'éteindre.

## Conséquences

- `POST /api/incidents/:id/deployments` répond `409` pour une équipe sans PC tactique à rejoindre
  (`assertPostFor`). Sans PC FAR actif, rien ne change : un poste se place toujours sur la carte
  avant le dispositif.
- Sur une opération que mène le PC FAR d'une autre, les fonctions d'un PC tactique se pourvoient et
  se relèvent depuis la fiche, ce qui n'était pas offert.
- `nextStep` gagne `far_chief` et `pct_chief`, avec la fonction à pourvoir (`seat`).
- `MapCanvas` lit le chemin de la page : `simulating` est vrai sous `/simulation`.
