# ADR 0032 — Capacité : des fiches nommées pour chaque entité, des engagements sur les incidents, un effacement gardé

- **Statut :** accepté
- **Date :** 2026-12-16
- **Portée :** `apps/api` : module `src/modules/roster/` généralisé (unités,
  hôpitaux, abris, morgues), nouveau module `src/modules/engagements/`
  (registre des engagements, recherche du personnel, recherche des moyens),
  routes `DELETE` des entités (`modules/domain/http/`), gardes d'effacement
  (`DomainService.registerRemovalGuard`), matrice (`dispatch`, `personnel`),
  contrat (`PeopleDirectoryView`, `MeansDirectoryView`, `PersonProfileView`,
  `VehicleProfileView`, `EngagementsBoardView`), événements temps réel
  `roster` (`holderIds`) et `engagements`. `apps/web` : section Capacité
  (Opsnet, Hospinet, Abris, Morgues, Personnel, Moyens et équipement).
  Complète l'ADR 0026.

## Contexte

La section Capacité doit répondre en crise à trois questions : **qui** et
**quoi** la station a sous la main, **où** c'est engagé, et **qui relever**.
Jusqu'ici :

- seules les unités tenaient des fiches nommées (ADR 0026) ; un hôpital, un
  abri ou une morgue n'avait qu'un effectif déclaré, sans un nom derrière ;
- la disponibilité d'une personne ou l'état d'un véhicule se déclarait à la
  main : rien ne disait sur quel incident ils étaient partis, ni depuis
  quand ;
- on créait une unité, un hôpital, un abri ou un site mortuaire, mais on ne
  pouvait pas l'effacer ;
- rien ne permettait de chercher une compétence (« un médecin réanimateur
  disponible », « une citerne d'eau », « des tentes ») à l'échelle de la
  station.

## Décision

1. **Toute entité tient ses fiches.** Le registre `roster` ne tient plus des
   unités mais des **entités** : unité, hôpital, abri, site mortuaire. Une
   fiche porte `holderKind` et `holderId` ; une mutation reste dans la même
   nature d'entité. Les routes suivent : `/units|hospitals|shelters|morgues/
   :holderId/members|vehicles`. Les droits sont ceux du module de l'entité :
   `personnel` et `equipment` pour une unité (inchangé), `hospinet`,
   `shelters`, `morgue` pour les autres, chaque responsable cantonné à la
   sienne.
2. **Une personne a une catégorie et des compétences.** Catégorie (médical,
   paramédical, secours, commandement, technique, logistique, médico-légal,
   social, soutien ; par défaut selon l'entité), jusqu'à 12 compétences
   libres, un poste téléphonique. Les véhicules gagnent les catégories
   véhicule médicalisé, autocar, embarcation et hélicoptère.
3. **Un registre des engagements** (`AF-n`), module à part, hexagonal :
   engager une personne, un véhicule ou du matériel d'un parc sur un
   **incident ouvert**, avec une mission en clair. Un lot est engagé **tout
   entier ou pas du tout** ; les refus sont dits ensemble. Une personne ou un
   véhicule n'a qu'un engagement ouvert à la fois. Le matériel sort du parc
   et y rentre **par le journal des mouvements** (ADR 0025) : on dit
   combien rentre, le reste est consommé. Engagée, une fiche passe
   « déployée » ou « engagée » ; elle ne change plus de disponibilité, ne
   se mute pas et ne se retire pas tant que l'engagement est ouvert.
   Libérée, elle revient disponible, au repos (personne) ou en maintenance
   (véhicule). Au-delà de **12 heures**, un engagement ouvert est signalé
   « relève à prévoir ». Un incident supprimé clôt d'office ses
   engagements.
4. **Deux recherches à l'échelle de la station** : `GET /directory/people`
   (toutes les personnes, leur entité et leur engagement en cours) sous
   `personnel:view`, le Responsable Unité ne recevant que son unité ;
   `GET /directory/means` (véhicules et matériel des parcs, avec ce qui est
   engagé) sous `equipment:view`. Servies entières : la recherche, la
   saisie semi-automatique et les graphiques se font à l'écran. Une fiche
   par personne ou véhicule (`/directory/people/:id`,
   `/directory/means/vehicles/:id`) donne son histoire et ses engagements.
5. **La doctrine de visibilité s'applique.** Engager vise un incident que le
   compte voit (sinon 404). Sur une fiche ou au registre, l'incident qu'il ne
   voit pas devient « Une autre opération » : il sait que la personne est
   prise, pas où.
6. **Droits.** Engager : `dispatch:create` ; libérer : `dispatch:update` ;
   lire le registre : `dispatch:view`. Deux cases de la matrice changent :
   la Cellule Verte (logistique) reçoit `dispatch` (AMV), puisqu'elle
   engage les moyens ; OPCOM, TACOM et la Cellule Bleue reçoivent
   `personnel:view`, puisqu'on ne peut engager une personne qu'on ne peut
   pas chercher.
7. **Effacer une entité** (`DELETE /units|hospitals|shelters|morgues/:id`,
   droit d'archiver du module) n'est permis que si elle ne tient plus rien :
   ni personnes, ni véhicules, ni engagement ou mission ouverte, ni lits
   occupés ou réservés, ni articles de parc, ni résidents, ni corps au
   registre, ni hôpital de campagne ouvert, ni compte responsable affecté.
   Sinon 409, avec la liste de ce qui reste. Chaque module déclare sa garde
   (`registerRemovalGuard`) : le domaine ne dépend d'aucun d'eux. Un numéro
   effacé n'est jamais redonné.
8. **Démonstration** : environ cinquante personnes et quinze véhicules de
   plus (médecins et paramédicaux des hôpitaux d'Al Haouz, équipes des abris,
   légistes des morgues, ambulances, autocar, citerne, camion frigorifique),
   ajoutés une fois aux stations déjà semées sans écraser une fiche
   d'opérateur ; les fiches « en mission » reçoivent leur engagement sur le
   séisme d'Al Haouz.

## Conséquences

Positives :

- chaque entité a ses noms et ses véhicules, et l'on sait qui est parti où,
  depuis quand, avec quelle mission ;
- la relève se voit : une liste des engagements de plus de 12 heures, et à
  côté, ceux de même spécialité qui sont disponibles ;
- le stock engagé est tracé au journal du parc, à l'aller et au retour ;
- une entité ne disparaît pas avec des gens, des patients ou des corps
  dedans.

Négatives :

- un engagement n'est pas une mission : il ne passe pas par la boucle
  d'ordres de l'unité (ADR 0024). Les deux coexistent ; l'engagement dit
  QUI et QUOI, la mission dit l'ORDRE ;
- la disponibilité « déployée » ou « engagée » peut encore se déclarer à la
  main, pour un départ que la plateforme ne suit pas ; une telle fiche n'est
  pas engageable tant qu'on ne la rend pas disponible ;
- les recherches sont servies entières (quelques milliers de fiches tout
  au plus par station) ; au-delà, il faudra paginer côté serveur ;
- l'effacement est définitif : il n'y a pas de corbeille.

## Alternatives écartées

- **Un registre de personnel par nature d'entité** : quatre fois la même
  forme et quatre recherches à réunir ; une seule liste nominative garde
  une seule unicité des matricules.
- **Engager par une mission** : une mission vise une entité, pas une
  personne ni dix tentes ; et le Responsable Hôpital n'émet pas d'ordres.
- **Archiver au lieu d'effacer** : l'archive existait pour les incidents ;
  pour une entité vide, la garder masquée n'apporte rien et brouille les
  listes. L'historique des fiches mutées garde le nom de l'entité.
- **Paginer et chercher côté serveur** : à l'échelle d'une station, la liste
  entière tient dans une réponse et permet la saisie semi-automatique sans
  aller-retour.
