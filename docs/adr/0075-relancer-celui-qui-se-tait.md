# ADR 0075 — Relancer celui qui se tait

- **Statut** : accepté
- **Date** : 31 décembre 2026
- **Suite de** : [0047](0047-le-compte-rendu-monte-le-point-redescend.md)

## Contexte

L'écran des comptes rendus nommait les entités en retard, et s'arrêtait là. Le PC
savait qui se taisait, sans savoir qui en répond ni pouvoir rien y faire depuis
cette liste. Le responsable, lui, voyait son retard sur son poste, s'il l'ouvrait.

Le registre de démonstration était vide : l'écran ne montrait ni compte rendu, ni
retard mesuré, et le PC FAR n'avait rien à reprendre pour sa synthèse.

## Décision

**Celui qui conduit relance d'un geste.** La liste des retards dit qui répond de
chaque entité. « Relancer » envoie au responsable une alerte qui ouvre son poste, où
l'attend le bouton pour rendre compte.

**Une relance se voit.** La liste dit qui a relancé, et quand ; le poste du
responsable aussi. Le PC tactique, le PC FAR et le COIA lisent la même liste : une
nouvelle relance dans les dix minutes est refusée, et le refus nomme celui qui a
déjà relancé. La relance s'efface au compte rendu suivant.

**On relance ce qu'on voit.** Le PC opérationnel ne relance pas une entité militaire
que personne ne lui a partagée : elle n'existe pas pour lui. Un responsable ne
relance personne.

**La démonstration a ses comptes rendus.** Cinq entités du séisme d'Al Haouz ont
rendu compte avant la synthèse du PC FAR ; trois se taisent encore.

## Conséquences

- `POST /api/sitreps/remind` (`missions:create`) ; `GET /api/sitreps/missing` rend
  aussi `holders` et `reminder`.
- La référence d'un compte rendu est la même partout : `SIT-0001`. L'écran disait
  `SITREP-001` et le journal `SIT-0001`.
- La section `reports` de `GET /catalog`, un tableau figé qu'aucun écran ne lisait,
  disparaît.
