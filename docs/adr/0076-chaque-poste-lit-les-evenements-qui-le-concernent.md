# ADR 0076 — Chaque poste lit les événements qui le concernent, et rien d'inventé

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0041](0041-moyens-militaires-et-civils.md), [0062](0062-chaque-pas-previent-le-suivant.md)

## Contexte

Le fil des événements suivait le droit d'ouvrir le tableau de bord national. Le PC
FAR, le PC tactique et le PC opérationnel, qui conduisent, lisaient « Aucun
événement » sur leur écran de veille.

Le poste web, lui, ajoutait au fil des événements tirés au hasard dans une liste
écrite d'avance. Rien ne les distinguait de ceux du serveur.

D'autres chiffres ne pouvaient rien dire : une « utilisation des moyens » et des
« véhicules » toujours vides, des « secourus » que personne ne saisit et que
l'assistant lisait comme un zéro. L'organigramme de démonstration portait des
fonctions absentes de l'ORSEC, tenues par des gens sans compte.

## Décision

**Le fil suit l'incident.** Qui voit un incident en lit les lignes. Une ligne sur un
moyen seul se lit par ceux qui conduisent l'opération qu'il sert, par sa région et par
celui qui en répond. Le niveau d'alerte et le plan ORSEC se lisent par tous. Un civil
ne lit pas ce qui touche un moyen militaire qu'on ne lui a pas partagé.

**Rien ne s'invente.** Toute ligne vient d'un geste enregistré par le serveur. La
simulation du poste web disparaît, ainsi que chaque chiffre sans source : l'écran
montre à la place les unités déployées et les convois en route ou prévus.

**On propose d'abord ce qu'on peut affecter.** La répartition range les unités par
groupe : les siennes, celles de sa région, celles de son côté, puis l'autre côté, à
qui l'on demande, et enfin celles qui servent déjà l'opération.

**La démonstration est cohérente.** Le tableau ORSEC, les plans, les formulaires et
les mouvements sont signés par les comptes de démonstration, avec les fonctions de
l'ORSEC. L'organigramme propose ces mêmes fonctions à la saisie.

## Conséquences

- `GET /api/feed` demande `incidents:view` et rend au plus 30 lignes (8 avant).
- `GET /api/analytics` : `kpis.unitsDeployed` et `samples.units` remplacent `kpis.util`.
- Une couleur de ligne est l'une des huit de `FEED_TINTS`. Le web les traduit : cinq
  n'existaient pas dans sa feuille de style et la pastille restait vide.
- Les initiales d'un compte ignorent un grade écrit en entier : « Colonel Tarik
  Mansouri » donne « TM ».
