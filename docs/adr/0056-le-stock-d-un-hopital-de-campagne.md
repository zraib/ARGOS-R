# ADR 0056 — Le stock d'un hôpital de campagne

- **Statut** : accepté, 31 décembre 2026
- **Complète** : [ADR 0027](0027-hopitaux-de-campagne-tenus-par-le-serveur.md), [ADR 0045](0045-parcours-d-une-demande.md)

## Contexte

Le commandement veut la fiche d'un hôpital de campagne « complète : lits, triage d'entrée, personnel,
stock, évacuations » ; les autres lisent, et ses demandes vont à l'hôpital de rattachement
(réponse 67). Le stock manquait. Son responsable pouvait demander « du sang », sans que rien ne dise
combien il en restait ni ce qui était arrivé.

Le module `inventory` tient les parcs de matériel : des véhicules, des tentes, des groupes
électrogènes, prêtés et rendus. Ici, on consomme.

## Décision

**Un module à part, `field-stock`.** Chaque hôpital de campagne a ses articles, rangés en six familles
(médicaments, sang, oxygène, pansements et solutés, matériel stérile, eau et vivres), avec une
quantité et un seuil.

- **La quantité ne se change pas à la main.** Elle bouge par un **bon**, signé et daté : reçu, utilisé,
  cédé, compté. Un bon porte plusieurs articles et passe en entier ou pas du tout. On ne sort jamais
  plus que ce qu'il y a.
- **Une erreur se corrige en comptant.** Un bon ne se modifie ni ne s'efface.
- **La demande part de l'article.** Elle garde l'article et la quantité (`supply`), et va d'abord à
  l'hôpital de rattachement. Quand il a répondu, l'article passe dans « À recevoir ». Le responsable
  note l'arrivée, avec ce qui est vraiment arrivé, et la demande se referme : elle ne se reçoit
  qu'une fois.
- **Sous le seuil, on le voit** : l'article monte en tête, « Aujourd'hui » le signale, et la fiche comme
  la liste des hôpitaux de campagne disent combien d'articles manquent. Un article déjà demandé n'est
  plus à faire.
- **IRIS montre ce qui a été utilisé en 24 heures, et n'annonce pas de jours restants.** Le
  commandement ne veut pas encore de délais chiffrés.
- **Celui qui tient la fiche tient le stock** : le responsable quand il y en a un, les cellules
  logistiques sinon. Tous ceux qui lisent l'hôpital lisent son stock.
- **Replié, l'hôpital ne reçoit ni ne consomme plus.** Il cède ce qui reste, et l'écran le rappelle.

## Conséquences

- (+) Une demande a une fin visible : le matériel est arrivé, ou il ne l'est pas.
- (+) L'hôpital de rattachement et la logistique voient ce qui manque avant qu'on le leur demande.
- (−) Les bons se saisissent à la main. Un oubli se rattrape au comptage suivant.
- (−) Ce qui est cédé à un autre hôpital de campagne n'entre pas tout seul dans son stock : celui qui
  reçoit note l'arrivée.
- (−) Pas de numéro de lot ni de date de péremption.

## Alternatives écartées

- **Étendre `inventory`.** Un parc prête et reprend ; un hôpital consomme. Les gestes, les droits et les
  écrans auraient divergé dans un même module.
- **Faire monter le stock dès que la demande est accordée.** On compterait du sang encore sur la route.
