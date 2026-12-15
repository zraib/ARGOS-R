# ADR 0027 — Les hôpitaux de campagne sont déployés et tenus par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/field-hospitals/`,
  contrat (`FieldHospital`, `FieldBoardView`), événement temps réel
  `fieldHospitals` ; liste figée, filtre de visibilité et route
  `GET /field-hospitals` retirés du domaine. `apps/web` :
  `lib/field-hospitals.ts`, `lib/store/slices/field-hospitals.ts`,
  `components/field-hospitals/`, fiche d'établissement d'Hospinet
  (`/capacite/hospinet`) et gestion du Responsable Hôpital
  (`components/responsibility/HospitalViews.tsx`).

## Contexte

Les hôpitaux de campagne apparaissaient sur la carte, dans Hospinet et dans
les synthèses, mais c'étaient cinq lignes figées du jeu de démonstration :
personne ne pouvait en déployer un, déclarer son occupation ni le replier.
Le bouton « Déployer un hôpital de campagne » avait été retiré parce qu'il
n'ajoutait qu'une entrée locale, perdue au rechargement. Une fiche ne portait
ni position (la carte la reconstruisait) ni date utilisable (`depuis` était un
texte libre).

## Décision

1. **Un module `field-hospitals` dans l'API**, hexagonal comme `roster` :
   `domain/` (règles pures), `ports/`, `application/`, `infrastructure/`,
   `http/`, avec son test d'architecture. Le registre vit dans l'instantané
   persistant (`field-hospitals`, table `state_snapshots` en production).
2. **Une fiche par hôpital de campagne** (`FH-n`), rattachée à
   l'établissement qui le déploie (`hid`) : nom, réseau (militaire ou civil,
   celui de l'établissement par défaut), capacité en lits (1 à 2 000),
   patients présents, état (opérationnel, montée en puissance, replié),
   position `[lon, lat]` (celle de l'établissement proposée), observation.
   Le nom est unique dans la station, sans tenir compte de la casse ni des
   accents (409). La station tient au plus 500 fiches.
3. **Déclarer l'occupation est un geste à part entière** : chaque envoi du
   nombre de patients date la déclaration et la signe (`reportedAt`,
   `reportedByName`), même si le nombre n'a pas changé. Il ne peut pas
   dépasser la capacité (400).
4. **Replier, ce n'est pas supprimer.** Un hôpital ne se replie que vide
   (409 « évacuez-les avant de replier ») ; replié, il garde son historique et
   ne se modifie plus, mais peut être rouvert. Le retrait d'une fiche est
   réservé aux erreurs de saisie.
5. **Chaque fiche garde son histoire** (30 derniers événements) :
   déploiement, champs modifiés (nommés), changement d'état. L'auteur est le
   compte de la session, l'heure celle du serveur.
6. **Deux lectures.** `GET /field-hospitals` sert le réseau ouvert
   (opérationnels et en montée en puissance), sans historique : c'est ce que
   lisent la carte, les synthèses et l'affecteur. `GET
   /hospitals/:id/field-hospitals` sert la fiche d'un établissement, repliés
   compris, avec ce que le compte peut y faire (`canDeploy`, `canEdit`,
   `canRemove`). Les écritures partent de l'établissement (`POST`, `PATCH`,
   `DELETE …/:fid`) ; une fiche qui n'est pas rattachée à l'établissement de
   la route est « introuvable » (404). Chaque écriture prévient en direct.
7. **Droits de la matrice, sans changement** : module `hospinet`. La cellule
   verte déploie et gère partout ; le Responsable Hôpital, pour son seul
   établissement (ScopeGuard, 403 ailleurs) ; l'administration fait tout,
   retrait compris ; les autres lecteurs d'Hospinet lisent.
8. **Pas de filtre de zone**, comme pour les établissements et les unités :
   un moyen sanitaire n'est pas un secret, et la place d'armes garde la vue
   nationale des moyens. Seuls les incidents sont filtrés par la portée.
9. **Données de démonstration** : les cinq hôpitaux de l'ancien jeu, déployés
   dans les heures qui suivent le séisme d'Al Haouz (jamais dans le futur).
   Ils sont retirés au démarrage quand `SEED_DEMO_DATA=off`.

## Conséquences

Positives :

- un hôpital de campagne déployé est vu par chaque poste, à sa place sur la
  carte, et compte dans les synthèses et l'affecteur ;
- son occupation est datée et signée : on sait qui l'a déclarée et quand ;
- un repli laisse une trace, et ne peut pas abandonner des patients.

Négatives :

- l'occupation est déclarée à la main : rien ne la relie encore aux fiches de
  triage qui y sont évacuées ;
- le personnel et le matériel d'un hôpital de campagne ne sont pas suivis ;
- le registre est servi entier, sans pages.

## Alternatives écartées

- **Garder les hôpitaux de campagne dans le domaine** : il aurait fallu
  continuer d'étendre `DomainService`, déjà trop large ; un module à part a ses
  règles, ses tests et ses droits.
- **En faire des établissements comme les autres** : un hôpital de campagne
  dépend d'un établissement, se replie et n'a ni services déclarés ni flotte ;
  le confondre avec un établissement fixe brouillerait Hospinet.
- **Supprimer la fiche au repli** : on perdrait qui l'a tenu et jusqu'à
  quand ; un repli est un état.
