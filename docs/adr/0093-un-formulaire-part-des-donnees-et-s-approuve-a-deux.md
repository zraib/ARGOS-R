# ADR 0093 — Un formulaire ICS part des données de l'opération, et s'approuve à deux

**Statut** : accepté. Complète les ADR 0022 (les formulaires ICS), 0041 (les moyens militaires et
les autorités civiles) et 0091 (le briefing).

## Contexte

Les formulaires ICS étaient huit pages blanches dans un tableau à filtres. L'officier y recopiait à
la main ce que la plateforme savait déjà : les unités, les lits, les canaux, les sans-abri. Celui
qui soumettait pouvait approuver. Un formulaire renvoyé revenait sans un mot, et personne n'était
averti qu'on l'attendait. Un plan d'action approuvé ne se sortait pas d'un bloc.

## Décision

**Le dossier d'une opération remplace le tableau.** D'un côté le plan d'action (202 à 206), ce que
les unités exécutent ; de l'autre le suivi (201, 209, 214), ce qu'on remet à la relève et à
l'échelon supérieur. Chaque nature dit où elle en est, ou qu'elle n'est pas établie. Ce qui attend
le compte est en tête : à approuver, ou renvoyé.

**On n'ouvre jamais une page blanche.** La nature choisie, chaque rubrique est déjà écrite avec les
données de l'opération : dispositif, ordres, missions, chaîne de prise en charge, lits, canaux,
main courante, tracés, dommages, vigilance. Rien n'est deviné : une rubrique dont la plateforme ne
sait rien reste vide. On peut aussi repartir du dernier formulaire de la même nature. Une fois
ouvert, le texte appartient à l'officier : les données ne bougent plus sous sa main, et un geste
les rappelle rubrique par rubrique.

**Un 204 parle d'une zone, un 214 d'un poste ou d'une unité.** L'un prend les unités que le PC
tactique de la zone emploie, l'autre les lignes de la main courante de ce poste, ou les heures des
ordres de cette unité.

**La période se choisit** : celle qui court ou la suivante, aux relèves de 7 h et de 19 h, comptées
depuis le jour de la déclaration. Elle se réécrit au besoin.

**Un formulaire s'approuve à deux.** Celui qui l'a soumis ne l'approuve pas. Renvoyer ce qu'un
autre a soumis demande une phrase, qui reste dans l'historique ; reprendre le sien n'en demande
pas. Un formulaire qui ne dit rien ne se soumet pas ; le seul nom de la zone ou du poste ne
suffit pas.

**Chacun est averti.** Les officiers de l'opération qui peuvent approuver reçoivent la soumission ;
celui qui a écrit reçoit l'approbation, ou le renvoi avec sa raison.

**Un brouillon reste entre ceux qui rédigent et approuvent.** Les autres lisent ce qui est soumis ou
approuvé. Un formulaire qui nomme un moyen militaire non partagé reste fermé aux autorités civiles ;
celui qui l'écrit le voit avant d'enregistrer. Une autorité civile lit alors « aucun ouvert à votre
lecture », et pas « pas encore établi », qui pourrait être faux.

**Le plan approuvé s'imprime d'un bloc**, avec la période, l'auteur de l'approbation et l'heure de
chaque feuille.

## Conséquences

- Le chef du PC FAR approuve : il reçoit `ics:update`. Il ne rédige pas de nouveau formulaire, sa
  cellule planification le fait.
- `GET /api/ics` rend pour chaque formulaire les passages ouverts au compte (`next`) ; l'écran ne
  rejoue aucune règle. `POST /api/ics/{id}/status` accepte `note`.
- L'adresse porte le formulaire ouvert (`?fiche=FI-3`) : une alerte y mène droit.
- Le texte écrit d'avance est dans la langue de celui qui prépare, comme tout document écrit.
- La forme suit les formulaires ICS de la FEMA cités à l'ADR 0022 ; la liste des rubriques ne
  change pas.

## Alternatives écartées

- **Des rubriques vivantes, recalculées à chaque lecture** : un plan approuvé doit dire ce qui a été
  approuvé, pas ce qui est vrai à l'heure où on le relit.
- **Approuver seul quand personne d'autre n'est en poste** : le COIA et le PC FAR peuvent toujours
  désigner un second officier ; une approbation de soi-même n'apprend rien à personne.
- **Un formulaire caviardé pour les autorités civiles** : une ligne retirée dit déjà qu'il y avait
  quelque chose à cacher.
