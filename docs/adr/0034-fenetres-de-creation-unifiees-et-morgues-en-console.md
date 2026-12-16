# ADR 0034 — Fenêtres de création unifiées, point sur la carte, morgues en console

- **Statut :** accepté
- **Date :** 2026-12-16
- **Portée :** `apps/api` : référentiel des communes (`communes.data.ts`,
  `cities.data.ts`), ligne `personnel` de la matrice, hôpitaux de campagne
  autonomes (`modules/field-hospitals/`, routes `field-hospitals`,
  `field-hospitals/standalone`, `field-hospitals/:fid`), position des abris à
  la lecture (`DomainService.listShelters`), contrat. `apps/web` :
  `components/console/PointPicker.tsx`, fenêtres d'ajout d'unité,
  d'établissement, d'abri, de site mortuaire, de morgue mobile et de
  déploiement d'hôpital de campagne, écran Hospinet, service morgue
  (`components/morgue/`), Personnel (`components/annuaire/`), couche des abris
  de la carte (`components/map/layers/shelters.ts`). Complète les ADR 0032 et
  0033.

## Contexte

Après la console commune d'Opsnet, Hospinet et Abris (ADR 0033), le reste de
Capacité parlait encore une autre langue : le site mortuaire et la morgue
mobile s'ajoutaient dans des formulaires d'avant, l'hôpital de campagne ne se
déployait que depuis la fiche d'un établissement, et le service morgue gardait
sa page en tuiles. Plusieurs manques se voyaient à l'usage :

- le choix de la commune ne proposait qu'une centaine de villes : une région
  comme Al Haouz n'en montrait que quelques-unes ;
- aucune fenêtre de création ne permettait de poser le point exact sur la
  carte, alors que la déclaration d'un incident le fait ;
- un hôpital de campagne se monte parfois loin de tout établissement (un
  douar isolé, un camp) : le rattacher de force faussait le réseau ;
- la liste nominative d'une unité ne s'enrichissait que par la Cellule Verte :
  l'administration et le chef d'unité la lisaient sans pouvoir y inscrire
  personne ;
- les abris n'apparaissaient pas sur la carte opérationnelle, faute de
  position pour ceux de départ ;
- Personnel n'avait pas les graphiques de Moyens et équipement.

## Décision

1. **Toutes les communes du Royaume.** Le référentiel des villes s'étend aux
   communes du découpage du recensement général de la population et de
   l'habitat 2024 (HCP, CC BY 4.0), placées sur leur centroïde OpenStreetMap
   (ODbL) : 1 422 communes s'ajoutent aux villes déjà nommées, 1 503 lieux
   au total.
   Les homonymes portent leur province entre parenthèses. La cascade
   région → province → commune liste donc toutes les communes d'une province.
2. **Le point sur la carte, dans chaque fenêtre de création.** Unité,
   établissement, abri, site mortuaire, morgue mobile et hôpital de campagne
   ont un bouton « Pointer sur la carte » qui ouvre la même carte que la
   déclaration d'incident. Le point posé remplit la cascade (commune la plus
   proche) ; sans point, la position est celle de la commune.
3. **Une seule langue de création.** Le site mortuaire, la morgue mobile et
   l'hôpital de campagne s'ouvrent dans le compositeur de l'ADR 0033 : étapes
   sur un rail, choix en tuiles, nombres au pas, aperçu de la carte de nœud,
   liste de ce qui manque avant de créer.
4. **Hôpital de campagne rattaché ou autonome.** Il se déploie depuis la page
   Hospinet elle-même, rattaché à un établissement ou autonome. Un autonome
   est tenu par la Cellule Verte et l'administration (le Responsable Hôpital
   n'a pas d'établissement à y engager) ; seule l'administration le retire. Le
   réseau Hospinet compte les hôpitaux de campagne ouverts avec les
   établissements.
5. **La liste nominative d'une unité.** La ligne `personnel` de la matrice
   est tranchée : l'administration a tous les droits (comme sur les
   hôpitaux, abris et morgues) ; le Responsable Unité inscrit et modifie dans
   sa seule unité ; il ne retire pas.
6. **Le service morgue en console.** Même bande de télémétrie, mêmes filtres,
   groupes et cartes de nœud qu'Opsnet, Hospinet et Abris, fiche de site en
   pleine page (`?site=`), vue d'analyse ; le registre des défunts reste tel
   quel. Personnel reçoit des graphiques au-dessus des résultats, chacun
   basculable en tableau, comme Moyens.
7. **Les abris sur la carte.** Une couche « Abris » colorée par taux
   d'hébergement, dans la légende et la sélection. Un abri sans position
   prend, à la lecture, celle de sa commune (sinon du chef-lieu de sa
   province) : elle n'est jamais écrite, poser le point exact reste le geste
   de l'opérateur.

## Conséquences

- Le référentiel des villes passe d'environ 80 à 1 503 entrées : le fichier
  de données pèse plus lourd dans le poste (une fois, mis en cache).
- Les centroïdes OpenStreetMap sont ceux du polygone de la commune, pas du
  chef-lieu : pour une commune rurale étendue, le point peut tomber à
  quelques kilomètres du douar principal. Le bouton « Pointer sur la carte »
  corrige.
- Un chef d'unité peut désormais inscrire du personnel : la liste nominative
  dépend de sa rigueur, l'historique de chaque fiche garde qui a inscrit quoi.
- L'administration retire des fiches de personnes, ce que seul le Super
  Administrateur faisait.
- Un hôpital de campagne autonome n'apparaît dans aucune fiche
  d'établissement : on le trouve dans le réseau Hospinet et dans sa propre
  fenêtre.
- La position déduite d'un abri est approximative ; elle sert la carte, pas
  un itinéraire.

## Alternatives écartées

- **Interroger un service de géocodage en ligne** pour chaque commune : la
  station doit fonctionner hors ligne, et le résultat varierait selon le
  fournisseur.
- **Écrire la position déduite dans la fiche de l'abri** : elle passerait
  pour une position déclarée, et une montée de version des graines ne
  saurait plus la distinguer.
- **Un hôpital de campagne rattaché à un établissement fictif** : il aurait
  faussé les chiffres de cet établissement et ouvert sa gestion à un
  Responsable Hôpital étranger à l'opération.
