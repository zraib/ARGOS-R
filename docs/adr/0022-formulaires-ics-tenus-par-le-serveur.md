# ADR 0022 — Les formulaires ICS sont tenus par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/ics/`, contrat
  (`IcsBoardView`, `IcsFormView`, `IcsEvent`, `IcsKind`, `IcsStatus`),
  événement temps réel `ics`, section `ics` retirée du catalogue (`/catalog`).
  `apps/web` : `lib/ics.ts`, `lib/store/slices/ics.ts`, écran
  `/operations/ics` et ses `_parts/`.

## Contexte

L'écran « Formulaires ICS » (section Opérations) listait huit formulaires
servis comme **constantes** par le catalogue : un code, un titre, un état, une
heure, un auteur. Aucun formulaire n'avait de contenu, personne ne pouvait en
ouvrir, en rédiger ni en approuver un. La matrice donne pourtant déjà
`ics:create` et `ics:update` à la cellule bleue, et la lecture à
l'administrateur et au TACOM.

Sur une opération, le poste de commandement documente chaque période
opérationnelle par une série de formulaires ICS : le briefing d'incident
(201), les objectifs (202), l'organisation (203), les missions (204), le plan
de transmissions (205), le plan médical (206), le résumé de situation (209) et
le journal d'activité (214). Chacun est rédigé, relu, puis approuvé par le
commandant des opérations de secours avant d'être diffusé.

## Décision

1. **Un module `ics` dans l'API**, hexagonal comme `damage`, `plans` et
   `triage` : `domain/` (règles pures), `ports/`, `application/`,
   `infrastructure/`, `http/`, avec son test d'architecture. L'état vit dans
   l'instantané persistant (`ics`, table `state_snapshots` en production).
2. **Un formulaire documente un incident** : numéro `FI-n` donné par le
   serveur, type (201, 202, 203, 204, 205, 206, 209 ou 214), incident, période
   opérationnelle (texte libre, 80 caractères), et les rubriques propres à son
   type (texte libre, 4 000 caractères chacune ; par exemple, pour le 209 :
   résumé de la situation, bilan humain, menaces et dégâts, moyens engagés,
   perspectives et besoins). Une rubrique inconnue du type est refusée (400).
3. **Circuit de validation, passages permis seulement :** brouillon → en
   révision ; en révision → approuvé ou → brouillon (renvoyé à la rédaction) ;
   approuvé → en révision (rouvert pour correction, il devra être approuvé de
   nouveau). Le contenu ne change qu'en brouillon ou en révision : un
   formulaire approuvé est figé (409). L'approbation garde qui et quand ; elle
   tombe à la réouverture.
4. **Le formulaire suit la portée de son incident** : un compte ne voit, ne
   rédige et n'ouvre de formulaire que sur un incident qu'il voit (TACOM et
   cellule bleue : l'opération où ils sont déployés). Hors de sa portée, un
   formulaire est « introuvable » (404), comme l'incident lui-même. Un
   incident supprimé emporte ses formulaires.
5. **Routes et droits, ceux de la matrice sans changement :** `GET /ics`
   (`ics:view`) ; `POST /ics` (`ics:create`) ; `PATCH /ics/:id` et
   `POST /ics/:id/status` (`ics:update`) ; `DELETE /ics/:id` (`ics:delete`,
   le seul Super Administrateur). Le tableau rendu dit au poste ce que le
   compte peut faire (`canCreate`, `canEdit`, `canDelete`). L'auteur et
   l'heure sont ceux de la session et du serveur ; un champ en trop est refusé
   (400). Chaque changement émet l'événement `ics`.
6. **Historique des gestes** sur chaque formulaire (30 gardés, l'ouverture
   toujours en tête) : ouverture, modification (avec les rubriques touchées),
   changement d'état.
7. **Données de démonstration :** les huit formulaires de l'ancien écran, sur
   le séisme d'Al Haouz (`INC-2616`), avec un contenu rédigé et les mêmes
   états. Ils sont retirés au démarrage quand `SEED_DEMO_DATA=off` ; un
   incident de démonstration où un opérateur a ouvert un formulaire reste.

## Conséquences

Positives :

- le poste de commandement rédige, fait relire et approuve ses formulaires
  dans IRIS, en direct sur chaque poste qui les lit ;
- un formulaire approuvé ne change plus sans être rouvert, et l'historique dit
  qui l'a rouvert ;
- chaque formulaire reste dans le périmètre de l'opération qu'il documente.

Négatives :

- les rubriques sont du texte libre : les tableaux des formulaires officiels
  (lignes de l'organigramme du 203, canaux du 205, hôpitaux du 206) ne sont pas
  encore des champs structurés, et rien n'est repris automatiquement des
  autres modules (ORSEC, triage, moyens) ;
- celui qui rédige peut aussi approuver : il n'y a pas de seconde signature ;
  le droit d'approuver est celui de modifier (`ics:update`, la cellule bleue) ;
- pas d'impression ni d'export au format officiel ;
- le tableau est servi en entier : au-delà de quelques milliers de
  formulaires, il faudra le servir par pages.

## Alternatives écartées

- **Des champs structurés pour chaque formulaire officiel** dès maintenant :
  huit formulaires et leurs tableaux, c'est un chantier en soi ; le texte libre
  par rubrique rend l'écran utile tout de suite et la forme se garde.
- **Réserver l'approbation au TACOM** : la matrice ne lui donne que la
  lecture ; l'ouvrir est une décision de doctrine, à prendre dans la matrice
  si besoin.
- **Laisser les formulaires visibles de tous les lecteurs** quelle que soit
  l'opération : un formulaire porte le détail d'une opération ; il suit la
  même portée que l'incident.
