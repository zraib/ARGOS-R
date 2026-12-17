# ADR 0035 — Responsables désignés, besoins et spécialités en liste, cartes lisibles

- **Statut :** accepté
- **Date :** 2026-12-17
- **Portée :** `apps/api` : champ `lead` des unités, établissements, abris,
  sites mortuaires (morgues mobiles comprises) et hôpitaux de campagne
  (`shared/leads.ts`, `modules/domain/leads.service.ts`), route
  `GET /api/leads/candidates`, `GET /api/comms/responsables`, besoins codés des
  abris (`shared/shelter-needs.ts`, `needItems`), spécialités des hôpitaux de
  campagne (`modules/field-hospitals/domain/care-specialties.ts`), graines v13,
  contrat. `apps/web` : `components/console/LeadPicker.tsx`, `ChipPicker.tsx`,
  `components/responsibility/` (`DesignateLeadModal`, `LeadOfPicker`, carte du
  responsable), fenêtres de création et de modification, formulaire de compte
  (Administration), carte des fenêtres de création
  (`components/incidents/LocationPreviewMap.tsx`), morgue mobile. Complète
  l'ADR 0034.

## Contexte

Les fenêtres de création unifiées (ADR 0034) ont rendu visibles d'autres
manques :

- la carte où l'on pose le point n'était qu'une image satellite : sans nom de
  ville ni route, on ne savait pas où l'on cliquait ;
- une entité n'avait pas de chef nommé. L'unité portait un « commandant » en
  texte libre, les autres rien ; on ne retrouvait pas la personne dans la
  plateforme, et l'écran « Qui tient quoi » ne connaissait que les comptes
  affectés ;
- le chef n'a pas toujours de compte le jour où l'entité est créée ;
- les besoins d'un abri étaient une phrase, impossible à compter ou à
  filtrer ;
- un hôpital de campagne n'avait pas de spécialités, alors qu'un
  établissement en a ;
- une morgue mobile engagée sur un incident partait de la position d'une
  ville, parfois à des dizaines de kilomètres du sinistre.

## Décision

1. **Un responsable désigné par entité, sans droit.** Chaque unité
   (commandant), établissement (directeur), hôpital de campagne (directeur),
   abri et site mortuaire, morgue mobile comprise (responsable), peut porter
   `lead` : le matricule, le nom et le grade d'un compte de la plateforme,
   avec la date de la désignation. La désignation ne donne **aucun droit** :
   ce que le compte voit et fait reste réglé par son profil et ses
   affectations. Elle se fait :
   - à la création (étape « Commandement », « Direction » ou « Responsable »,
     facultative) ;
   - ensuite, sur la fiche (bouton « Désigner » / « Changer » de la carte du
     responsable) ou dans la fenêtre de modification, avec la permission de
     modifier l'entité et la même portée qu'avant (le chef d'unité dans sa
     seule unité, etc.) ;
   - ou depuis le compte : le formulaire de compte a un champ « Responsable
     de », qui propose l'entité de l'affectation choisie. C'est ainsi qu'on
     rattache un chef créé après son entité.
2. **Une recherche avec suggestions.** Les candidats sont les comptes actifs
   que le lecteur peut voir (`GET /api/leads/candidates`, `comms:view`). La
   recherche porte sur le nom, le grade et le matricule ; les profils qui
   correspondent à la fonction (chef d'unité pour une unité, etc.) passent en
   tête. Une personne qui tient déjà une autre entité est signalée, pas
   bloquée.
3. **Le commandant d'unité suit la désignation.** Quand un commandant est
   désigné, le texte `cmdt` de l'unité devient son grade et son nom ; s'il est
   retiré, « — ». Le texte d'avant est gardé tant que personne n'est désigné,
   et la fenêtre de modification le montre comme ancien libellé.
4. **Qui tient quoi.** `GET /api/comms/responsables` met en tête les
   responsables désignés, puis les titulaires d'affectation comme avant. Les
   hôpitaux de campagne y entrent par leur directeur.
5. **Les besoins d'un abri en liste.** Douze besoins codés (eau, vivres,
   couvertures, tentes, soins, sanitaires, éclairage, chauffage, vêtements,
   enfance, soutien psychologique, personnel) se cochent comme les capacités
   d'une unité (`needItems`). Le texte `needs` devient une remarque libre. Les
   abris déjà enregistrés sont convertis une fois : les mots reconnus
   deviennent des besoins cochés, le reste reste en remarque.
6. **Les spécialités d'un hôpital de campagne.** La même liste de vingt
   spécialités que les services d'un établissement, cochée au déploiement et
   modifiable ensuite.
7. **Une carte qui se lit.** La carte des fenêtres de création a deux fonds,
   « Plan » (fond vectoriel avec villes, villages, routes et leurs noms) et
   « Satellite » (imagerie avec routes et noms par-dessus). Quand le fond
   n'est pas joignable (station sans Internet, mode souverain), la carte
   dessine elle-même le contour du Royaume et les noms des provinces, puis
   des communes en zoomant, depuis le référentiel embarqué.
8. **La morgue mobile près de l'incident.** Quand la morgue mobile est
   engagée sur un incident, la fenêtre propose un point entre 2 et 3 km de
   l'incident : la localité voisine si elle est à cette distance, sinon un
   point à 2,5 km dans sa direction. Elle remplit la cascade et le nom du site
   (« Près de … »), et montre l'incident avec des cercles de 2 et 3 km sur la
   carte. L'opérateur peut déplacer le point.

## Conséquences

- Un nom affiché sur une fiche ne dit rien des droits : un commandant désigné
  sans profil de chef d'unité ne modifie pas son unité. La fenêtre le rappelle.
- La recherche des candidats suit la visibilité des comptes : un lecteur qui
  ne voit pas un compte ne peut pas le désigner.
- Un compte désactivé reste affiché comme responsable jusqu'à ce qu'on le
  change ; il ne sort plus dans les suggestions.
- Le texte libre du commandant d'unité reste pour les unités d'avant ; tant
  qu'il n'est pas remplacé par une désignation, il ne renvoie à personne.
- La conversion des besoins d'abri devine depuis des mots : un besoin rédigé
  autrement reste en remarque, à cocher à la main.
- Le fond « Plan » vient d'OpenFreeMap : sans Internet ou en mode souverain,
  on n'a que le contour et les noms embarqués, sans routes.
- Le point proposé pour la morgue mobile est géométrique : il ne sait rien du
  terrain (oued, relief, accès) ; c'est un point de départ, pas un choix.

## Alternatives écartées

- **Donner des droits au responsable désigné** : deux sources de droits
  (profil et désignation) rendraient la matrice illisible et la revue des
  accès impossible.
- **Créer un compte fantôme à la création de l'entité** quand le chef n'a pas
  encore de compte : de faux comptes se mêleraient aux vrais dans
  l'administration et l'annuaire.
- **Un champ texte libre pour tous les responsables**, comme l'ancien
  commandant : on ne retrouverait pas la personne, et un homonyme suffirait à
  tromper.
- **Ajouter des noms de lieux sur l'imagerie depuis un service en ligne** :
  la station doit fonctionner hors ligne ; le référentiel embarqué suffit pour
  s'orienter.
