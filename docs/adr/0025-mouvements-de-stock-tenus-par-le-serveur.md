# ADR 0025 — Les mouvements de stock sont tenus par le serveur

- **Statut :** accepté
- **Date :** 2026-12-15
- **Portée :** `apps/api` : nouveau module `src/modules/inventory/`, points
  d'accroche `DomainService.observeEquipment`, `shiftEquipmentStock` et
  `receiveEquipment` dans `domain`, contrat (`InventoryBoardView`,
  `MovementView`), événement temps réel `inventory`, section `movements` et
  type `Movement` retirés du catalogue. `apps/web` : `lib/inventory.ts`,
  `lib/store/slices/inventory.ts`, écran `/capacite/moyens` et son `_parts/`.

## Contexte

L'écran « Moyens et équipements » a trois vues : le catalogue des articles
de chaque parc, les articles sous leur seuil, et les mouvements de stock. Les
articles et leurs stocks sont réels depuis l'étape 3 : chaque Responsable
Équipement gère le parc de son unité (`/equipment-parks/:id/items`). Les
mouvements, eux, étaient huit lignes figées du catalogue de démonstration,
avec des dates écrites en toutes lettres (« Hier 18:40 ») ; rien ne les
reliait aux stocks, et personne ne pouvait en inscrire. Un stock changeait à
la main dans la gestion du parc, sans trace de qui, quand, ni pourquoi.

## Décision

1. **Un module `inventory` dans l'API**, hexagonal comme `dispatch` et
   `ics` : `domain/` (règles pures), `ports/`, `application/`,
   `infrastructure/`, `http/`, avec son test d'architecture. Le journal vit
   dans l'instantané persistant (`inventory`, table `state_snapshots` en
   production). Les articles et leurs stocks restent ceux du domaine.
2. **Quatre natures de mouvement.** Entrée : le parc reçoit d'une source
   extérieure (dite en clair). Sortie : le parc envoie vers une destination
   (dite en clair), ou pour un incident. Transfert : d'un parc à un autre de
   la station. Correction : le stock compté diffère du stock tenu, raison
   obligatoire. Chaque mouvement porte un numéro `MV-n`, l'article et son
   parc, la quantité, l'écart signé, le stock après, d'où et vers où, la
   note, l'auteur et l'heure du serveur.
3. **Le stock suit le mouvement, et rien ne se fabrique.** Une sortie ou un
   transfert ne prend pas plus que le stock (409) ; une correction doit
   changer quelque chose (409). Tout est vérifié avant de toucher au stock,
   sans attente entre la vérification et l'écriture : deux sorties
   simultanées ne prennent pas deux fois le même stock.
4. **Un transfert fait naître l'article chez celui qui reçoit** s'il n'en a
   pas de même désignation (même catégorie, même état, seuil 0), sinon il le
   complète. Le parc qui reçoit n'a pas à confirmer : un transfert inscrit
   est réputé livré.
5. **La gestion des parcs s'inscrit aussi au journal.** Un article ajouté
   avec un stock (« mise en service »), un stock corrigé à la main, un article
   retiré avec ce qu'il restait (« retrait du parc ») deviennent des
   corrections, au nom du compte qui l'a fait. Le domaine ne connaît pas le
   journal : il offre un point d'accroche (`observeEquipment`) où le module
   `inventory` s'inscrit au démarrage, même inversion que pour les missions
   et la file du répartiteur. Un changement sans quantité (article ajouté ou
   retiré à zéro, état ou seuil modifié) n'est pas un mouvement.
6. **Droits de la matrice, sans changement.** Lire le journal :
   `equipment:view`, comme l'inventaire qu'il explique. Inscrire :
   `equipment:create`. Le Responsable Équipement n'inscrit que pour le parc
   qui lui est affecté (le parc qui envoie, ou qui reçoit pour une entrée) ;
   hors de son parc, 403, comme les routes de gestion des parcs ; sans parc
   affecté, rien (refus par défaut). L'administration inscrit pour tout parc.
   Un incident inconnu ou hors de la portée du compte est « introuvable »
   (404).
7. **Le journal est append-only** : un mouvement ne se modifie ni ne
   s'efface ; une erreur se corrige par un mouvement inverse ou une
   correction. Le serveur en garde 20 000 et sert les 500 plus récents, avec
   leur nombre total ; il nomme aussi les parcs de la station, pour qu'un
   compte qui ne lit pas le référentiel des unités voie des noms complets.
8. **Données de démonstration :** neuf mouvements cohérents avec les stocks
   semés (sorties vers le séisme d'Al Haouz et les crues de l'Ourika, deux
   entrées, un transfert, une correction) ; les stocks d'aujourd'hui sont ceux
   d'après ces mouvements, le journal les explique sans les rejouer. Ils sont
   retirés au démarrage quand `SEED_DEMO_DATA=off`. Une unité de
   démonstration dont le parc a des mouvements d'opérateurs n'est pas
   retirée.

## Conséquences

Positives :

- chaque variation de stock dit qui, quand, combien, d'où, vers où et
  pourquoi, en direct sur chaque poste qui lit l'inventaire ;
- le Responsable Équipement inscrit ses sorties et ses réceptions dans IRIS,
  et le stock de son parc suit sans saisie à la main ;
- une sortie pour un incident garde le lien vers l'opération.

Négatives :

- le parc qui reçoit un transfert ne confirme pas la réception ;
- une sortie n'est pas un prêt : rien ne rappelle le matériel à rendre ;
- les articles ne sont pas numérotés un à un (pas de numéro de série) ;
- le journal n'est servi que par ses 500 mouvements les plus récents : il
  faudra le servir par pages et par parc pour remonter plus loin.

## Alternatives écartées

- **Garder le stock éditable seul et déduire les mouvements des écarts** :
  on saurait de combien, jamais d'où ni vers où. Le mouvement est le geste ;
  le stock en est la conséquence.
- **Refuser toute correction du stock hors mouvement** (retirer `stock` de
  la route de gestion du parc) : un changement de contrat pour les écrans
  existants, alors qu'inscrire la correction au journal donne la même
  traçabilité.
- **Un transfert en deux temps** (expédié, puis reçu par l'autre parc) :
  plus juste, mais il faut un état « en transit » et un geste de plus pour le
  parc qui reçoit ; gardé pour plus tard.
