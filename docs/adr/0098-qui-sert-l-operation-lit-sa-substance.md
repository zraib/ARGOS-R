# ADR 0098 — Qui sert l'opération lit sa substance

**Statut** : accepté. Complète les ADR 0065 (identifier le danger) et 0109 (la fiche d'une
substance).

## Contexte

La fiche d'un incident NRBC lisait sa substance dans le référentiel, que les responsables d'une
entité n'ouvrent pas. Sur la fuite de chlore du port de Casablanca, la directrice de l'hôpital qui
reçoit les blessés lisait donc : « Substance pas encore identifiée. » C'était faux, et l'alerte
reçue au même moment nommait le chlore. Une lecture manquée, réseau coupé, disait la même chose.

La fiche de conduite (protection, premiers soins, comportement du nuage) ne s'ouvrait que depuis la
section Simulation, loin de l'opération qui en a besoin.

Sur la même fiche rapide, trois autres choses trompaient ce lecteur : « Voir le panache », que le
serveur lui refuse ; un personnel engagé de « 0 », faute de lire les unités ; des sous-incidents
nommés par leur code (`toxic_release`), faute de lire leur catalogue.

## Décision

**Qui lit l'incident lit ce qui s'y est répandu.** `GET /api/nrbc/incidents/:id/substance` rend la
fiche de la substance identifiée, à qui a le droit de lire les incidents et dans sa seule portée. Le
référentiel, sa recherche et le panache restent à ceux qui ont `nrbc:view` : rien ne change dans la
matrice des droits.

**La fiche s'ouvre depuis l'opération.** « Lire la fiche de la substance », sous les distances, sur
la fiche entière comme sur la fiche rapide. Elle se présente au nom de l'incident, et non de la
Simulation. Elle n'offre pas « Tracer un panache » : l'incident a le sien.

**Trois états, trois phrases.** Pas encore identifiée ; en cours de lecture ; identifiée mais pas
lue, avec « Réessayer ».

**« Voir le panache » ne paraît qu'à qui peut le lire.**

**Un effectif ne se totalise que si l'on lit toutes les unités engagées.** Sinon la fiche rapide dit
combien d'unités sont engagées.

**Le catalogue des sous-incidents suit l'incident** : les sous-incidents arrivent avec lui, donc qui
le lit peut les nommer (`GET /api/sub-incident-types` passe de `subincidents:view` à
`incidents:view`). En déclarer un demande le même droit qu'avant.

## Conséquences

- `useIncidentSubstance(incident)` sert les fiches ; `useSubstance` ne sert plus que la fenêtre où
  l'on identifie le danger, qui choisit dans le référentiel.
- `SubstanceSheetModal` ne relit pas une fiche déjà complète, et accepte l'origine à afficher
  (`eyebrow`).
- Une substance retirée du catalogue après coup répond `404` : la fiche dit alors qu'elle n'a pas pu
  être lue.

## Alternative écartée

**Donner `nrbc:view` aux responsables** : cela leur ouvrirait le simulateur, le référentiel et le
panache de toutes les hypothèses, pour un besoin qui tient à une opération.
