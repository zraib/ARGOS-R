# ADR 0026 — La liste nominative et le parc de véhicules sont tenus par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/roster/`, contrat
  (`MembersView`, `VehiclesView`), événement temps réel `roster`, section
  `roster` et types `PersonRecord`/`Availability` retirés du catalogue.
  `apps/web` : `lib/roster.ts`, `lib/store/slices/roster.ts`,
  `components/roster/`, fiche d'unité (`/capacite/unites`) et parc du
  Responsable Équipement (`components/responsibility/EquipmentViews.tsx`).

## Contexte

La fiche d'une unité a trois volets : le personnel, l'équipement, les
véhicules. L'équipement est réel depuis l'étape 3 (le parc de chaque
Responsable Équipement). Le personnel était quatorze lignes figées du
catalogue de démonstration, sans unité nommée, que personne ne pouvait
modifier. Les véhicules n'existaient pas : le volet affichait un état vide.
L'effectif d'une unité n'était qu'un nombre déclaré, sans un seul nom
derrière.

## Décision

1. **Un module `roster` dans l'API**, hexagonal comme `inventory` et
   `dispatch` : `domain/` (règles pures), `ports/`, `application/`,
   `infrastructure/`, `http/`, avec son test d'architecture. Les deux
   registres vivent dans l'instantané persistant (`roster`, table
   `state_snapshots` en production).
2. **Une fiche par personne** (`PE-n`) : matricule, grade, nom, fonction,
   spécialité, disponibilité (déployé, disponible, repos, indisponible),
   observation. **Une fiche par véhicule** (`VH-n`) : immatriculation,
   catégorie (véhicule léger, camion, ambulance, engin, citerne, autre),
   modèle, état (engagé, disponible, en maintenance, hors service),
   observation. Le matricule et l'immatriculation sont uniques dans la
   station, sans tenir compte de la casse (409). Une unité tient au plus
   2 000 fiches de chaque sorte.
3. **Chaque fiche garde son histoire** (30 derniers événements) :
   inscription, champs modifiés (nommés), changement de disponibilité ou
   d'état, mutation d'une unité à une autre (les deux noms). L'auteur est le
   compte de la session, l'heure celle du serveur.
4. **Les routes partent de l'unité** : `/units/:unitId/members` et
   `/units/:unitId/vehicles` (lire, inscrire), `…/:id` (modifier, retirer).
   Le ScopeGuard cantonne un responsable à la sienne sans lire la fiche.
   Muter une personne ou réaffecter un véhicule, c'est changer son unité ;
   une fiche qui n'est pas dans l'unité de la route est « introuvable »
   (404). Chaque écriture prévient en direct les deux unités concernées.
5. **Droits de la matrice, sans changement.** Liste nominative : module
   `personnel`. La lisent l'administration, la cellule verte et le
   Responsable Unité, celui-ci pour SA seule unité (ce sont des noms) ; la
   cellule verte inscrit, modifie et mute ; retirer une personne n'est ouvert
   qu'au super-administrateur (personne n'a `personnel:archive`). Parc de
   véhicules : module `equipment`, comme le parc d'équipement. Le lit tout
   compte qui lit l'équipement ; le Responsable Équipement inscrit et modifie
   dans SON parc ; l'administration fait tout, retrait compris. Le serveur dit
   à l'écran ce que le compte peut faire sur cette unité (`canAdd`,
   `canEdit`, `canRemove`).
6. **L'écran suit les droits.** La fiche d'une unité n'affiche que les
   volets que le compte peut lire. Le Responsable Équipement n'ouvre pas la
   liste des unités (pas de `teams:view`) : son parc de véhicules s'affiche
   sous l'inventaire, dans « Ma responsabilité ».
7. **Données de démonstration :** les quatorze personnes de l'ancien
   catalogue, réparties dans six unités, et quinze véhicules ; les fiches
   engagées sur le séisme d'Al Haouz portent l'événement qui les y a mises.
   Elles sont retirées au démarrage quand `SEED_DEMO_DATA=off`. Une unité de
   démonstration qui tient des fiches inscrites par des opérateurs n'est pas
   retirée.

## Conséquences

Positives :

- chaque unité a ses noms et ses véhicules, tenus à jour par ceux qui en
  répondent, en direct sur chaque poste qui les lit ;
- une mutation se voit des deux côtés, avec qui l'a faite et quand ;
- la liste nominative reste lisible seulement par ceux qui en ont besoin.

Négatives :

- l'état « engagé » d'un véhicule et la disponibilité d'une personne sont
  déclarés à la main : rien ne les relie encore aux missions ni à la file du
  répartiteur ;
- l'effectif déclaré de l'unité n'est pas calculé à partir de la liste ;
  l'écran montre les deux ;
- le Responsable Unité lit sa liste mais ne peut pas changer la
  disponibilité de ses gens (la matrice lui donne `personnel:view`) : ce
  serait une décision sur la matrice ;
- une liste est servie entière, sans pages.

## Alternatives écartées

- **Tirer le personnel des comptes utilisateurs** : tout le monde n'a pas de
  compte, et un compte n'est pas une affectation.
- **Mettre les véhicules dans le parc d'équipement** (un article avec une
  quantité) : un véhicule est une pièce unique, avec une immatriculation et
  un état ; un stock ne dit pas lequel est en panne.
- **Deux modules, un par registre** : la même forme deux fois ; un seul
  module garde les routes de l'unité ensemble.
