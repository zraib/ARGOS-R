# ADR 0089 — Une opération se suit d'un bout à l'autre

**Statut** : accepté. Complète les ADR 0042 (le dispositif), 0068 (le COIA coordonne) et
0087 (la carte). Remplace l'écran « Situation nationale » et la mosaïque.

## Contexte

La section Opérations comptait quatorze écrans sans fil entre eux. Trois d'entre eux
répondaient à la même question : la mosaïque montrait les incidents en tuiles, la situation
nationale les remontrait en graphiques, le registre les remontrait en lignes. La carte,
pièce maîtresse de la conduite, n'était dans aucun.

Rien ne disait où en était une opération ni ce qu'elle attendait. Il fallait ouvrir la fiche,
lire le dispositif, puis les ordres, puis les points, pour comprendre qu'il manquait un PC
tactique. Et chaque écran oubliait l'opération qu'on venait de quitter : la choisir dans le
triage n'apprenait rien à la répartition.

## Décision

**L'accueil est la carte et la liste, côte à côte.** La carte est la carte opérationnelle,
réduite aux opérations et cadrée sur elles. Un repère choisi amène sa ligne sous les yeux.
Trois autres regards sont des onglets du même écran (`?vue=`) : le dispositif militaire par
région, ce qui vient, le bilan national. Un onglet que le serveur refuserait de remplir ne se
montre pas.

**Une opération passe par cinq étapes** : alerte, dispositif, engagement, conduite, clôture.
Elles se lisent sur des faits que la plateforme tient déjà (le PC FAR, les PC tactiques, les
ordres et leurs jalons, la clôture proposée). Personne ne les coche. Une étape sautée reste
visible comme manquante.

**Chaque opération dit la chose qu'elle attend, et de qui.** Une seule, la première qui
bloque la suite : valider une clôture, activer un PC FAR, installer un PC tactique, affecter
des unités, obtenir leur réponse, écrire le point. Le bouton n'apparaît qu'à ceux qui peuvent
le faire, et mène au geste. Ce qui attend ce compte passe en tête de la liste, avec les
signalements et les communiqués à trancher.

| Ce que l'opération attend | Quand | De qui |
| --- | --- | --- |
| valider la clôture | elle est proposée | COIA, état-major, Ministère de l'Intérieur |
| mettre fin au PC FAR | c'est proposé | COIA |
| activer un PC FAR | il est demandé, ou l'opération est critique et n'en a pas | COIA |
| installer un PC tactique | un PC FAR conduit sans relais sur le terrain | PC FAR |
| affecter des unités | aucune n'y est | COIA, PC FAR, PC opérationnel |
| obtenir une réponse | un ordre n'a pas de réponse | responsables d'unité |
| écrire le point | le PC FAR n'a rien écrit à l'heure dite, ou depuis quatre heures | PC FAR |

Une opération critique déjà servie par des unités ne « presse » pas le COIA d'activer un PC
FAR : la proposition reste, sans passer devant les autres.

**On suit une opération.** Choisie dans le bandeau, ou en venant de sa fiche
(`?incident=INC-…`), elle vaut pour la répartition, le triage, les proches, les comptes
rendus, les formulaires ICS et les communiqués : chaque écran ne montre qu'elle, et la propose
dans ses fenêtres. La carte s'ouvre sur elle. Le choix reste affiché et se retire d'un geste ;
il vit le temps de l'onglet. Une alerte qui mène à une autre opération rend la vue entière
plutôt que d'ouvrir une fiche absente de sa propre liste.

**Le menu suit l'ordre d'une opération** : conduite, moyens engagés, victimes et familles,
comptes rendus, liaison.

## Conséquences

- `lib/operations/stages.ts` est pur et testé : étapes, chose attendue, geste permis.
- `/operations/situation` et `/dashboard` mènent à `/operations`. Le module `dashboard` de la
  matrice reste : il ouvre les onglets Dispositif et Bilan national.
- Un écran se borne à l'opération suivie avec `follows` dans `lib/nav.ts` et `useScope()`.
- Les dommages et les bons de travail ne portent pas encore d'opération : ils ne se bornent pas.

## Alternatives écartées

- **Une colonne par étape, à faire glisser.** L'étape se lit sur des faits : la déplacer à la
  main ferait mentir l'écran.
- **Garder l'opération suivie d'une session à l'autre.** On rouvrirait IRIS le lendemain sur une
  section à moitié vide sans se souvenir pourquoi.
