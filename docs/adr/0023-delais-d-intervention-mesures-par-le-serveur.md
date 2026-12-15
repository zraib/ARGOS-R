# ADR 0023 — Les délais d'intervention sont mesurés par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/analytics/` (route
  `GET /analytics`, contrat `AnalyticsView`), heure d'acceptation notée sur les
  missions (`MissionSnapshot.acceptedAt`), section `analytics` retirée du
  catalogue (`/catalog`), `TriageService` exporté par son module.
  `apps/web` : `analytics` chargée avec le domaine et relue sur l'événement
  `triage`, écran `/anticipation/analytique`, Copilot.

## Contexte

L'écran « Analytique » montrait quatre indicateurs dont deux restaient vides :
le délai moyen alerte → arrivée sur site et le délai évacuation → admission,
avec la mention « Non suivi pour l'instant ». Les graphiques « Temps de
réponse » et « Résultats du triage » n'apparaissaient jamais : le serveur les
rendait à `null` faute de source.

Les sources existent pourtant. Une mission d'engagement d'unité (`order`) porte
son heure d'émission (l'alerte) et les jalons « en route » et « sur site »,
datés par le serveur quand l'unité les franchit. Depuis l'ADR 0021, chaque fiche
de triage garde ses déplacements datés : départ en évacuation, admission. Seule
l'heure d'acceptation de la mission n'était pas notée.

L'analytique était calculée par le domaine (`DomainService.computeAnalytics`),
servie dans le catalogue. Le domaine ne peut pas lire les missions ni le triage :
ces modules dépendent de lui, pas l'inverse.

## Décision

1. **Un module `analytics` dans l'API**, hexagonal : `domain/` (calcul pur sur
   des faits minimaux), `ports/` (les registres lus, l'heure), `application/`,
   `infrastructure/` (adaptateurs vers `DomainService`, `MissionService`,
   `TriageService`), `http/`, avec son test d'architecture. Il lit trois
   registres et n'en écrit aucun ; rien n'est gardé, chaque lecture recalcule.
2. **`GET /analytics`** sous `analytics:view`, la permission de l'écran. La
   section `analytics` quitte le catalogue ; les deux rôles qui tenaient
   l'analytique par `dashboard:view` (administrateur, stratégique) tiennent aussi
   `analytics:view`.
3. **La mission note son acceptation** (`acceptedAt`, heure du serveur). Une
   mission d'avant cette note n'a pas l'étape « alerte → acceptation », mais
   garde son alerte → sur site.
4. **Ce qui se mesure, sur les 30 derniers jours** (date de fin de l'étape) :
   - alerte → acceptation, acceptation → départ, départ → sur site, sur les
     missions d'engagement d'unité ;
   - alerte → sur site : l'indicateur « délai moyen d'intervention » ;
   - tri → départ en évacuation, et évacuation → admission (depuis le dernier
     départ en évacuation, si une évacuation a été annulée puis reprise) :
     l'indicateur « évacuation → admission ».
   Chaque délai est une moyenne au dixième de minute et dit sur combien de
   mesures il repose. Une mesure dont une date manque, dont la fin précède le
   début ou tombe hors de la fenêtre n'entre pas. Sans mesure, le délai vaut
   `null` et l'écran le dit.
5. **Issues du triage** : toutes les fiches, réparties en admises, laissées
   libres, en évacuation, sur site et décédées (catégorie noire).
6. **Le reste ne change pas** : tendance sur 7 jours, taux de clôture,
   saturation des établissements qui ont déclaré, utilisation des moyens
   mesurés ; l'utilisation globale reste sans source (`null`).
7. **L'écran** reçoit des clés stables pour les étapes et les issues, et les
   nomme dans sa langue ; l'analytique est lue avec le domaine (relue à chaque
   changement du domaine, donc des missions) et relue à chaque changement du
   triage.

## Conséquences

Positives :

- les deux indicateurs et les deux graphiques se remplissent avec ce que les
  unités et la cellule bleue enregistrent déjà ;
- chaque chiffre dit sur combien de mesures il repose ;
- le domaine ne dépend toujours ni des missions ni du triage.

Négatives :

- la mesure ne vaut que si les gestes sont faits à l'heure : une unité qui
  marque « sur site » en retard allonge le délai ;
- une transmission de mission (`handover`) et les transferts de victimes
  (`transfer`) ne sont pas mesurés ;
- pas de délai par incident, par région ni par unité ; pas de percentile, la
  moyenne seule ;
- pas de missions de démonstration (une mission naît d'un geste réel) : sur
  une démonstration, le délai d'intervention reste vide tant que personne n'a
  engagé une unité.

## Alternatives écartées

- **Garder le calcul dans le domaine** et lui faire lire les missions et le
  triage : le domaine dépendrait des modules qui dépendent de lui.
- **Mesurer l'évacuation sur les missions de transfert** : deux sources pour le
  même chiffre finissent par se contredire ; le triage tient déjà le parcours.
- **Semer des missions de démonstration** pour montrer un délai : des boucles
  que personne n'a ouvertes apparaîtraient dans les boîtes des unités.
