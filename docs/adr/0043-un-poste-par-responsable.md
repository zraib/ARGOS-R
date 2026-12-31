# ADR 0043 — Un poste par responsable : la fiche de l'entité, une seule fois

- **Statut** : accepté, 31 décembre 2026
- **Amende** : [ADR 0007](0007-missions-boucle-fermee.md) (demande de moyen),
  [ADR 0012](0012-service-morgue-chaine-de-garde.md) et
  [ADR 0027](0027-hopitaux-de-campagne-tenus-par-le-serveur.md) (gestes des responsables)

## Contexte

« Chaque responsable doit avoir un espace complet pour gérer son entité ; chaque
entité a ses spécificités. » Jusqu'ici :

- le responsable avait un tableau de bord et une page de saisie écrits à part, plus
  pauvres que la fiche de la même entité dans les registres de Capacité ;
- le responsable d'une unité, d'un abri, d'une morgue ou d'un parc ne pouvait pas
  demander de moyen : la liste des incidents de la fenêtre était vide pour lui ;
- un point de situation pouvait être envoyé au nom d'une autre entité ;
- l'hôpital de campagne n'avait ni page à lui, ni effectifs, ni lits par service ;
- un responsable ajoutait un service ou un article sans pouvoir l'enlever.

## Décision

**Une entité a une seule fiche.** Les registres de Capacité, la supervision et le
responsable ouvrent la même (`EntityRecord`). Ce qui est ajouté à l'une l'est aux
autres. Les vues de `components/responsibility/*Views` et la page `/gestion`
disparaissent ; l'ancienne adresse renvoie au poste.

**Le poste est cette fiche, plus ce qui n'appartient qu'à son responsable.**
`PosteContext` ajoute trois onglets et change le nom de l'écran (« Mon hôpital »,
« Mon abri », « Ma morgue mobile ») :

| Onglet | Ce qu'on y fait |
| --- | --- |
| Aujourd'hui | les ordres reçus à accuser, ce qui presse dans l'entité avec le geste qui le règle, le prochain compte rendu |
| Demandes | demander un moyen, suivre la réponse, retirer ce qui attend encore |
| Comptes rendus | envoyer son point de situation et relire les précédents |

Ce qui presse se déduit de la fiche (`lib/poste.ts`, fonctions pures) : services
pleins, corps attendus, stock sous le seuil, relève dépassée… Chaque entité a ses règles.

**Une demande entre dans la file du répartiteur.** `POST /dispatch/requests` prend
l'entité dans la portée du compte, jamais dans la requête. Une entité militaire
s'adresse au PC FAR et le COIA est prévenu ; une entité civile s'adresse au PC
opérationnel. L'écran ne le demande pas. Les missions `resource_request` déjà
ouvertes vont à leur terme ; on n'en crée plus.

**On ne rend compte que de son entité.** `POST /sitreps` refuse les autres.

**Le responsable enlève ce qu'il a mis.** Un service de l'hôpital, un article du
parc : droit de modifier, et être le responsable de l'entité ou détenir l'archivage
(`assertRemover`). L'entité elle-même reste à l'Administrateur.

**L'hôpital de campagne a sa fiche**, avec lits par service, effectifs et véhicules.
Son responsable tient tout, sauf le rattachement (militaire ou civil).

**La morgue mobile reçoit, prélève et transfère.** Identifier un défunt et remettre
un corps à la famille reviennent à une morgue fixe ; le serveur le refuse ailleurs.

## Conséquences

- Un défaut corrigé sur une fiche l'est pour tout le monde. L'inverse est vrai aussi :
  une modification faite pour un registre se voit dans les sept postes, qu'il faut
  donc essayer tous.
- Le poste a plus d'onglets que l'ancien tableau de bord. « Aujourd'hui » vient en
  premier pour que personne n'ait à les parcourir.
- Un client écrit avant cette décision reçoit 400 s'il crée une mission
  `resource_request` ; le message donne la nouvelle route.
- Un compte ne tient encore qu'une entité par nature.
- Personne ne relance une demande restée sans réponse : les délais viennent avec les
  interactions entre cellules.

## Écarté

- **Étendre `dispatch` aux responsables** : ils auraient lu toute la file, dont les
  demandes des autres entités.
- **Garder deux écrans, l'un simple, l'autre complet** : les deux divergeaient déjà.
- **Laisser choisir le destinataire d'une demande** : le responsable n'a pas à savoir
  qui commande quoi pour obtenir de l'eau.
