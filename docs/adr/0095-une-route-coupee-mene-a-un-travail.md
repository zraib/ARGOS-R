# ADR 0095 — Une route coupée mène à un travail, puis à un nouveau constat

**Statut** : accepté. Complète les ADR 0066 (le bon de travail), 0089 (l'opération suivie) et 0092
(un dommage appelle une suite).

## Contexte

Une route coupée au relevé des dommages appelait un barrage, et c'était tout. Le travail qui
l'aurait rouverte se commandait ailleurs, sur un bon de travail qui ne connaissait pas le lieu :
personne, en lisant le relevé, ne savait si quelqu'un y travaillait, et le travail fini ne
ramenait personne sur place pour dire que l'on passe de nouveau. La route restait « coupée » dans
IRIS bien après sa réouverture.

Les bons de travail, eux, vivaient hors de l'opération : pas de bon sur la fiche d'une opération,
pas d'opération suivie sur leur écran, et un tableau de six colonnes, une par état du registre,
qui dépassait d'un écran ordinaire sans dire à qui c'était de jouer.

## Décision

**Un constat appelle le travail qui le répare.** La fiche de dommage ouvre un bon de travail déjà
rempli : l'objet (« Rétablir le passage : Pont submersible, Oued Ourika »), l'opération, la
priorité. Restent l'unité et l'échéance. Le bon garde la référence de la fiche (`damageId`), et un
lieu n'a qu'un travail en cours à la fois.

**La fiche dit où en est le travail** à tous ceux qui lisent le relevé, même à qui ne lit pas les
bons : son étape, l'unité, l'échéance. Un collaborateur civil apprend qu'un travail est en cours ;
l'unité militaire qui le fait ne lui est nommée que si elle lui est montrée (ADR 0041).

**La boucle se ferme sur place.** Une route ou un réseau hors d'usage sans travail en cours est
« à faire ». Le travail contrôlé par la logistique, c'est le constat qui est à refaire : celui qui
repasse dit si l'on passe. S'il dit non, un autre travail est à donner. Un bâtiment inhabitable
n'appelle pas d'office un travail : on reloge et l'on isole d'abord ; le bon reste possible depuis
la fiche, pour le mettre en sécurité.

**Le tableau des bons se range par qui doit agir** : à approuver (logistique), à faire et en cours
(unité), à contrôler (logistique), vérifiés. « Approuvé » et « assigné » tiennent dans la même
colonne, ils attendent le même geste. La colonne qui attend le compte le dit. L'écran suit
l'opération choisie dans le bandeau, et la fiche d'une opération a ses travaux, dans la partie
« Moyens ».

**Les unités proposées sont triées** : celles qui ont la capacité du travail d'abord (le génie
pour une route), puis celles qui servent déjà l'opération, puis les plus proches, avec leur
distance.

**Une seule disposition dans la section** : quatre chiffres, une rangée avec le filtre et le
geste, puis le contenu. Les écrans « Recherche d'un proche », « Communiqués de presse », « Triage »
et le registre des incidents la suivent ; la recherche d'un proche ouvre la première demande, comme
les communiqués ouvrent le premier texte.

## Conséquences

- `POST /api/damage/:id/repair` (`workorders:create`) ouvre le bon depuis le relevé ; `409` si un
  travail y est en cours ou si l'opération est close. `GET /api/damage` porte `repair` sur chaque
  fiche qui en a un. Le module `damage` s'appuie sur `orders`, jamais l'inverse.
- `work_orders` gagne la colonne `damage_id` (migration `0005`), vide pour les bons d'avant.
- Un bon déplacé vers une autre opération ne répare plus le lieu de la première.
- Un pas sur un bon lié émet aussi l'événement `damage` : les postes ouverts sur le relevé se
  relisent.
- L'écran calcule lui-même ses quatre chiffres sur les bons affichés ; `GET /api/orders/summary`
  reste pour qui intègre l'API.
