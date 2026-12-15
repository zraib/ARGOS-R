# ADR 0021 — Le triage de masse est tenu par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/triage/`, contrat
  (`TriageBoardView`, `TriagePointView`, `TriageVictimView`, `TriageEvent`,
  `TriageColor`, `TriageStage`), événement temps réel `triage`, sections
  `triageZones`, `triageFlow` et `victims` retirées du catalogue (`/catalog`).
  `apps/web` : `lib/triage.ts`, `lib/store/slices/triage.ts`, écran
  `/operations/triage` et ses `_parts/`.

## Contexte

L'écran « Triage » (section Opérations) affichait trois zones de triage, des
compteurs de flux et huit victimes servis comme **constantes** par le
catalogue. Personne ne pouvait enregistrer une victime, la retrier, ni dire
qu'elle était partie vers un hôpital ; les compteurs de flux ne
correspondaient même pas aux zones (47 + 21 + 63 victimes d'un côté, 107 de
l'autre). La matrice donne pourtant déjà `triage:create` et `triage:update` à
la cellule bleue.

Au poste de tri, chaque victime reçoit une étiquette numérotée et une
catégorie START (rouge, jaune, vert, noir). Le commandement a besoin de
savoir combien de victimes de chaque catégorie attendent encore sur place,
combien sont en route et où, combien sont admises.

## Décision

1. **Un module `triage` dans l'API**, hexagonal comme `damage` et `plans` :
   `domain/` (règles pures), `ports/`, `application/`, `infrastructure/`,
   `http/`, avec son test d'architecture. L'état vit dans l'instantané
   persistant (`triage`, table `state_snapshots` en production).
2. **Des points de tri** (poste médical avancé, point de regroupement),
   ouverts, renommés, fermés et rouverts. On n'enregistre une victime qu'à un
   point ouvert ; deux points ouverts ne portent pas le même nom. Un point
   fermé garde ses fiches. Un point ne se retire que s'il n'a aucune fiche.
3. **Une fiche par victime :** le numéro de l'étiquette (unique, casse
   ignorée), la catégorie START, le point où elle a été triée, l'étape de son
   parcours, la destination, une observation libre, l'heure du premier tri,
   l'historique des gestes (30 gardés, l'enregistrement toujours en tête).
   La fiche ne porte ni nom ni identité : l'étiquette suffit au triage.
4. **Parcours, passages permis seulement :** sur site → en évacuation (vers
   une destination nommée) ou → laissée libre après soins ; en évacuation →
   admise (destination confirmée ou corrigée) ou → sur site (évacuation
   annulée). Une victime admise ou laissée libre a quitté le triage : sa
   fiche ne change plus. Une victime en catégorie noire ne quitte pas le
   point par ce registre.
5. **Nouveau tri** sur site ou en évacuation ; la même catégorie se confirme
   (le geste dit quand la victime a été revue). Pas de décès constaté en
   route : la victime est d'abord ramenée au point.
6. **Routes et droits, ceux de la matrice sans changement :**
   `GET /triage` (`triage:view`) ; `POST /triage/points` et
   `POST /triage/victims` (`triage:create`) ; `PATCH /triage/points/:id`,
   `POST /triage/victims/:id/retriage`, `POST /triage/victims/:id/stage`
   (`triage:update`) ; `DELETE /triage/points/:id` et
   `DELETE /triage/victims/:id` (`triage:delete`, le seul Super
   Administrateur). Le tableau rendu dit au poste ce que le compte peut faire
   (`canRecord`, `canUpdate`, `canDelete`). L'auteur et l'heure sont ceux de
   la session et du serveur ; un champ en trop est refusé (400). Chaque
   changement émet l'événement `triage`.
7. **Les chiffres se déduisent des fiches** : compteurs START, parcours (sur
   site, en évacuation, admises, laissées libres), et détail par point. Il
   n'y a plus de compteur saisi à part, qui pourrait contredire la liste.
8. **Données de démonstration :** les trois points de l'ancien écran, avec
   les mêmes effectifs par catégorie, et un point de regroupement déjà fermé ;
   les fiches sont tirées d'une règle fixe (pas de hasard), les plus anciennes
   déjà admises ou laissées libres. Elles sont retirées au démarrage quand
   `SEED_DEMO_DATA=off` ; un point de démonstration où un opérateur a
   enregistré une victime reste.

## Conséquences

Positives :

- le triage se tient depuis IRIS, en direct sur chaque poste qui le lit ;
- chaque chiffre de l'écran se retrouve dans la liste des fiches ;
- l'historique de chaque fiche dit qui a trié, retrié, évacué, et quand.

Négatives :

- une fiche n'est pas reliée à un incident ni à une victime nommée du bilan
  (`victims`) : le rapprochement reste à faire à l'hôpital ou à la morgue ;
- le parcours s'arrête à l'admission : l'hôpital n'est pas prévenu par IRIS,
  et le lit n'est pas compté dans Hospinet ;
- une victime en catégorie noire reste au point : son transfert vers une
  morgue passe par le module morgue, pas par ce registre ;
- le tableau est servi en entier : au-delà de quelques milliers de fiches, il
  faudra le servir par pages ;
- l'analytique ne lit pas encore ces fiches (`triageOutcomes` reste vide).

## Alternatives écartées

- **Garder des compteurs par zone, saisis à la main** : deux sources pour le
  même chiffre finissent par se contredire, comme sur l'ancien écran.
- **Identifier la victime (nom, âge) dès le tri** : au poste de tri, on n'a
  souvent ni le temps ni l'information ; le bilan nominatif existe déjà dans
  l'incident.
- **Ouvrir l'enregistrement aux unités de terrain (`resp_unit`)** comme pour
  les dommages : la matrice donne le triage à la cellule bleue ; l'étendre
  est une décision de doctrine, à prendre dans la matrice si besoin.
