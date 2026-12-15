# ADR 0024 — La file du répartiteur est tenue par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/dispatch/`, point
  d'accroche `MissionService.observe` dans `missions`, contrat
  (`DispatchBoardView`, `NeedView`, `NeedEvent`), événement temps réel
  `dispatch`, route `GET /dispatch/queue` et type `QueueItem` retirés du
  domaine. `apps/web` : `lib/data/dispatch.ts`,
  `lib/store/slices/dispatch.ts`, écran `/operations/repartition` et ses
  `_parts/`.

## Contexte

Sur l'écran « Répartition », la colonne de gauche mêlait deux sources :

- les **demandes de moyens** émises depuis le terrain (un hôpital saturé, un
  abri à court d'eau), qui sont des missions et se soldent par leur boucle ;
- cinq **besoins** servis comme constantes par `GET /dispatch/queue`.

Ces besoins n'avaient pas de vie : personne ne pouvait en inscrire, engager
une unité pour l'un d'eux ne le faisait pas sortir de la file, et rien ne
permettait de retirer un besoin inscrit en double. La matrice donne pourtant
déjà `dispatch:create` et `dispatch:update` à l'OPCOM, au TACOM et à la
cellule bleue.

## Décision

1. **Un module `dispatch` dans l'API**, hexagonal comme `ics` et `triage` :
   `domain/` (règles pures), `ports/`, `application/`, `infrastructure/`,
   `http/`, avec son test d'architecture. L'état vit dans l'instantané
   persistant (`dispatch`, table `state_snapshots` en production).
2. **Un besoin appartient à un incident** : numéro `REQ-n` donné par le
   serveur, nature (logistique, évacuation sanitaire, abris), urgence
   (urgent, prioritaire, normal), objet (160 caractères), et le point où le
   servir, par défaut celui de l'incident. La file les range : ceux qui
   attendent d'abord, le plus urgent puis le plus ancien ; ensuite ceux qui
   en sont sortis, le plus récent d'abord.
3. **Un besoin sort de la file de deux façons.** Servi : engager une unité
   pour lui émet un ordre (mission `order`) par la même boucle que l'écran,
   puis marque le besoin servi avec l'unité et l'ordre ; les deux ou rien.
   Tout est vérifié avant l'émission (besoin encore ouvert, motif, unité
   connue et libre) : un ordre ne part jamais pour un besoin qui ne peut pas
   le recevoir. Annulé : motif obligatoire (doublon, couvert autrement, sans
   objet) ; un besoin annulé est final.
4. **Un besoin revient dans la file quand son ordre tombe.** Si l'unité
   refuse l'ordre, ou si son émetteur la relève, le besoin attend de nouveau,
   avec la cause et le motif dans son historique. Les missions ne connaissent
   pas la file : elles offrent un point d'accroche (`MissionService.observe`)
   où le module `dispatch` vient s'inscrire au démarrage, même inversion que
   la cascade des incidents. Un besoin servi ne s'annule pas : on relève
   d'abord l'unité.
5. **Le besoin suit la portée de son incident** : un compte ne voit, n'inscrit
   et ne sert de besoin que sur un incident qu'il voit (OPCOM, TACOM et
   cellule bleue : l'opération où ils sont déployés). Hors de sa portée, un
   besoin est « introuvable » (404). Un incident supprimé emporte ses besoins.
6. **Routes et droits, ceux de la matrice sans changement :**
   `GET /dispatch/needs` (`dispatch:view`) ; `POST /dispatch/needs`
   (`dispatch:create`) ; `POST /dispatch/needs/:id/cancel`
   (`dispatch:update`) ; `POST /dispatch/needs/:id/serve` (`dispatch:update`
   **et** `missions:create`, puisqu'il émet un ordre). La file rendue dit au
   poste ce que le compte peut faire (`canCreate`, `canEdit`, `canEngage`).
   Chaque changement émet l'événement `dispatch`.
7. **Historique des gestes** sur chaque besoin (30 gardés, l'inscription
   toujours en tête) : inscription, service (unité, ordre, motif), annulation
   (motif), retour dans la file (cause, ordre, motif de l'unité).
8. **Données de démonstration :** les cinq besoins de l'ancienne file, sur le
   séisme d'Al Haouz et les crues de l'Ourika, et un sixième annulé comme
   doublon. Aucun n'est servi : les ordres n'ont pas de données de
   démonstration. Ils sont retirés au démarrage quand `SEED_DEMO_DATA=off`.
9. **Les demandes de moyens du terrain ne changent pas** : ce sont des
   missions, soldées par leur destinataire. L'écran les montre dans la même
   file que les besoins, un répartiteur n'ayant pas deux files à surveiller.

## Conséquences

Positives :

- la conduite inscrit, sert et annule ses besoins dans IRIS, en direct sur
  chaque poste qui lit la file ;
- engager une unité pour un besoin le sort de la file, et un ordre refusé ou
  annulé l'y remet : la file dit ce qui attend vraiment ;
- chaque besoin garde qui l'a inscrit, quelle unité l'a servi par quel ordre,
  et pourquoi il a été annulé ou est revenu.

Négatives :

- le point d'un besoin est celui de l'incident, sauf s'il est donné par l'API :
  l'écran ne permet pas encore de le placer sur la carte ;
- un besoin servi le reste quand son ordre se termine : la file ne vérifie pas
  que le besoin est réellement couvert sur le terrain ;
- un incident clos garde ses besoins ouverts jusqu'à ce qu'on les annule ;
- la file est servie en entier : au-delà de quelques milliers de besoins, il
  faudra la servir par pages.

## Alternatives écartées

- **Réconcilier à la lecture** (relire les ordres à chaque `GET` et remettre
  dans la file les besoins dont l'ordre est tombé) : une lecture qui écrit, et
  des postes qui n'apprennent le retour qu'à leur prochaine lecture.
  L'abonnement aux transitions met la file à jour au moment même.
- **Laisser l'écran émettre l'ordre puis solder le besoin** en deux appels :
  un ordre pouvait partir pour un besoin déjà servi ailleurs, ou un besoin
  rester ouvert après un ordre émis. Le serveur fait les deux ensemble.
- **Fondre les besoins dans les missions** (une mission `resource_request`
  par besoin) : une demande de moyens a un destinataire qui la solde ; un
  besoin de la file est servi par l'engagement d'une unité. Ce sont deux
  boucles différentes.
