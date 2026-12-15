# ADR 0028 — Les mouvements de transport sont inscrits, suivis et tenus par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/transport/`, contrat
  (`TransportMovement`, `TransportBoardView`), événement temps réel
  `transport` ; liste figée des mouvements, itinéraires de convois
  (`vehRoutes` du référentiel) et route `GET /dispatch/movements` retirés du
  domaine ; `RosterService` exporte le parc nommé (`fleet`, `findVehicle`).
  `apps/web` : `lib/transport.ts`, `lib/store/slices/transport.ts`, vue
  « Mouvements » de la répartition (`app/operations/repartition/_parts/`),
  couche « Véhicules » de la carte (`components/map/layers/markers.ts`).

## Contexte

La vue « Mouvements » de la répartition et les convois de la carte venaient
du jeu de démonstration : quatre lignes figées dont le navigateur faisait
avancer la progression d'un point toutes les dix secondes, et trois
itinéraires sur lesquels la carte faisait rouler des losanges en boucle. Rien
ne s'inscrivait, rien ne se suivait : un convoi réel n'avait aucune place, et
ce que l'écran montrait n'était vrai pour personne. Les véhicules nommés des
unités (ADR 0026) et les traceurs GPS (ADR 0008) existaient pourtant déjà.

## Décision

1. **Un module `transport` dans l'API**, hexagonal comme `roster` et
   `field-hospitals` : `domain/`, `ports/`, `application/`, `infrastructure/`,
   `http/`, avec son test d'architecture. Les mouvements vivent dans
   l'instantané persistant (`transport`, table `state_snapshots` en
   production).
2. **Une fiche par mouvement** (`TR-n`), rattachée à un incident : nature
   (logistique, sauvetage, évacuation sanitaire, ravitaillement, autre),
   libellé, moyens en texte libre, véhicules nommés du parc des unités,
   départ et destination (un nom et une position chacun), chargement,
   observation, durée prévue du trajet (1 minute à 7 jours). La station en
   tient au plus 5 000.
3. **Quatre états** : prévu, en route, arrivé, annulé. Le départ fixe l'heure
   de départ et l'arrivée prévue (départ + durée) ; un mouvement peut être
   inscrit déjà parti. En route, un **point de situation** donne une
   position, un temps restant, ou une observation (au moins l'un des trois) ;
   le temps restant déplace l'arrivée attendue. L'arrivée et l'annulation
   (motif obligatoire) closent la fiche : un geste sur une fiche close est
   refusé (409). La durée d'un mouvement parti ne change plus (409) : son
   arrivée se corrige par un point de situation.
4. **Le serveur calcule à chaque lecture** l'avancement, le temps restant, le
   retard sur l'arrivée prévue au départ et la **position du moment**, avec
   sa source : le traceur GPS posé sur l'un des véhicules du mouvement (cible
   `vehicle` du registre des traceurs) quand sa position est plus récente que
   le dernier point de situation ; sinon ce point ; sinon une estimation sur
   la ligne droite du départ à la destination, à l'heure. L'avancement repose
   sur la distance restante quand une position réelle existe, sur le temps
   écoulé sinon ; en route, il plafonne à 99 % tant que l'arrivée n'est pas
   déclarée. L'écran dit d'où vient la position.
5. **Chaque fiche garde son histoire** (30 derniers gestes, la création
   toujours) : inscription, champs modifiés (nommés), départ, points de
   situation, arrivée, annulation. L'auteur est le compte de la session,
   l'heure celle du serveur.
6. **Routes** : `GET /transport/movements` (les mouvements des incidents que
   le compte voit, en route d'abord par arrivée attendue, puis prévus, puis
   clos ; avec `canCreate`, `canEdit` et le parc nommé pour composer un
   mouvement), `POST /transport/movements`, `PATCH …/:id`, `POST
   …/:id/depart|report|arrive|cancel`. Chaque geste rend la liste et prévient
   en direct (`transport`). Un incident ou un véhicule inconnu est 404 ; une
   modification vide, 400.
7. **Droits de la matrice, sans changement** : module `dispatch`. OPCOM,
   TACOM et la cellule bleue inscrivent et suivent ; l'administration lit.
   Le parc nommé n'est servi qu'à qui écrit et lit l'équipement. La cellule
   verte, qui n'a aucun droit sur `dispatch`, ne voit pas les mouvements :
   lui en ouvrir la lecture est une décision de matrice, laissée au
   responsable du projet.
8. **Portée** : un mouvement suit la visibilité de son incident (doctrine de
   visibilité). Un poste déployé ne voit et ne touche que les mouvements de
   son opération ; hors de portée, un mouvement est « introuvable » (404).
9. **Un incident supprimé emporte ses mouvements.** Un incident de
   démonstration pour lequel des opérateurs ont inscrit ou suivi des
   mouvements n'est pas retiré quand `SEED_DEMO_DATA=off` ; une fiche de
   démonstration touchée par un opérateur devient la sienne.
10. **Données de démonstration** : cinq mouvements sur le séisme d'Al Haouz,
    datés par rapport au démarrage (quatre en route, dont deux en retard, un
    prévu), avec des points de situation signés. Ils sont retirés au
    démarrage quand `SEED_DEMO_DATA=off`.
11. **La carte pose chaque convoi en route à sa position du moment**, ambre
    s'il est en retard, en contour si la position n'est qu'estimée, avec un
    trait pointillé départ → position → destination. Plus d'animation : un
    convoi bouge quand les mouvements sont relus (geste, événement temps
    réel, ou relecture chaque minute tant que la vue est ouverte).

## Conséquences

Positives :

- un convoi inscrit est vu par chaque poste de l'opération, à sa place sur
  la carte, avec une arrivée attendue qui suit les points de situation ;
- un boîtier posé sur un camion du convoi le fait avancer seul sur la carte ;
- l'assistant et le compte rendu de situation comptent les mouvements réels
  (en route, en retard).

Négatives :

- l'état des véhicules nommés ne change pas avec le mouvement (un camion en
  route reste « disponible » dans le parc tant qu'on ne le dit pas) ;
- le serveur ne connaît pas la route suivie : le trait relie les points, il
  ne dessine pas l'itinéraire ;
- un mouvement n'est pas encore lié à un besoin servi de la file du
  répartiteur ni à un mouvement de stock ;
- la liste est servie entière, sans pages.

## Alternatives écartées

- **Laisser le navigateur faire avancer les convois** : deux postes
  verraient deux positions différentes, et aucune ne serait vraie.
- **Dériver les mouvements des ordres de mission** : un convoi de
  ravitaillement ou un hélicoptère d'évacuation n'est pas toujours un ordre à
  une unité ; le mouvement a son propre cycle (départ, points, arrivée).
- **Stocker une position estimée** : elle vieillirait dans la fiche ; la
  calculer à la lecture la garde juste et dit qu'elle est estimée.
