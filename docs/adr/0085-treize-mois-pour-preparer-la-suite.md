# ADR 0085 — Treize mois d'opérations pour préparer la suite

**Statut** : accepté. Remplace la partie écran de l'ADR 0023 (les délais restent
mesurés par le serveur) et prolonge l'ADR 0084.

## Contexte

L'écran « Analytique » alignait des moyennes sur trente jours, une jauge de lits et
un camembert de gravité. Trois chiffres sur quatre se lisaient déjà ailleurs, et
aucun ne disait quoi faire. Une moyenne cache le cas qui compte : une unité qui met
cinq heures disparaît derrière dix qui mettent quarante minutes.

Ce que chacun écrit en fermant une opération ou un exercice n'était relu nulle part.

## Décision

**L'écran devient « Retour d'expérience ».** Il sert à préparer la prochaine
opération, pas à constater la dernière. Le serveur compte treize mois, pour que le
mois en cours ait le même mois de l'an dernier en face (`GET /analytics`).

Chaque partie répond à une question, et mène au geste qui suit :

| Question | Ce que l'écran montre | Le geste |
| --- | --- | --- |
| Combien de temps prend chaque étape ? | le schéma de l'ordre à la zone, puis du tri au lit | raccourcir la plus longue |
| Qu'est-ce qui revient ? | régions et natures d'opération | ouvrir les plans de la case |
| Qu'est-ce qui revient sans plan ? | aléa revenu deux fois, aucun plan en vigueur | rédiger le plan |
| Quand ? | treize mois par famille ; jours et heures de l'alerte | caler les permanences |
| Où arrive-t-on tard ? | délai par région face au pays | placer une unité d'avance |
| Qu'est-ce qui dure ? | durée par nature, au-delà d'un jour | prévoir la relève |
| Qu'en a-t-on retenu ? | les mots de la clôture et des exercices | relire l'opération |

**Une médiane et les plus longs, pas une moyenne.** « Une fois sur deux, 58 min ou
moins ; neuf fois sur dix, 5 h 15 ou moins. » Sous dix mesures, l'écran donne le
plus long au lieu d'un « neuf sur dix » qui ne voudrait rien dire. Le nombre de
mesures est toujours écrit.

**Compter n'est pas nommer.** Les comptes portent sur toute la station. Une
opération n'est nommée (titre, victimes, enseignement) que si le compte la voit
(ADR 0076). Les délais ne portent que sur les moyens que le compte voit : un compte
civil ne mesure pas les unités militaires (ADR 0041).

**La démonstration a un passé** : vingt-six opérations fictives, closes et archivées,
avec leurs unités, leurs délais et leur enseignement (`seed.history.ts`, jeu v21).

## Conséquences

- Une opération archivée ne compte plus dans la gravité, le statut ni les victimes
  du moment (`GET /dashboard/stats`) : elle appartient au passé.
- Le Copilot garde des indicateurs de la station (`computeIndicators`), sans couleur.
- Une station neuve montre une page qui dit comment elle se remplit.
- L'écran se relit quand une unité change d'étape ou qu'une fiche de triage bouge.

## Alternatives écartées

- **Prédire la prochaine opération** : vingt opérations par an ne permettent pas une
  probabilité. L'écran dit ce qui s'est passé à la même saison et laisse juger.
- **Classer les unités de la plus rapide à la plus lente** : un long trajet tient à
  la distance, pas à l'équipage. Le délai se lit par région.
- **Un formulaire d'enseignements à part** : le mot se demande déjà à la clôture
  (ADR 0061) et à la fin d'un exercice (ADR 0060).
