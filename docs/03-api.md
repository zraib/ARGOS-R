# Référence API

> **Document généré** par `npm run docs:api` à partir du contrat versionné
> (`packages/api-client/openapi.json`, synchronisé avec le code par
> `npm run contract:sync`) et des décorateurs des contrôleurs. Ne pas éditer à la main : modifier le
> code, puis régénérer.

Monolithe modulaire NestJS. Base : `http://localhost:3005/api` ·
documentation interactive (Swagger) : `http://localhost:3005/api/docs`.

## Règles d'accès

- Toute route exige un jeton porteur (`Authorization: Bearer <jwt>`) sauf
  celles marquées **publique**.
- La colonne **Accès** est la permission `ressource:action` exigée par la
  garde `PermissionsGuard` (défaut-refus). Sans cette permission : **403** ;
  sans jeton : **401**. « authentifié (soi-même) » (`@SelfService()`) désigne
  les routes ouvertes à tout compte connecté, sans permission de la matrice :
  celles qui n'agissent que sur la session appelante, et les références que
  chaque poste lit pour composer son menu.
- Les permissions sont résolues côté serveur à partir de la matrice
  `shared/permissions.ts` (voir [Sécurité](04-securite.md)). Le test
  `authz-coverage.spec.ts` refuse toute route sans l'un de ces trois marqueurs.


## Santé — `/api/health`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/health` | **publique** | Sonde de vivacité (publique) |
| `GET` | `/api/station/iris-autorite.crt` | **publique** | Certificat de l'autorité HTTPS de la station, à installer sur chaque poste (public) |

## Authentification — `/api/auth`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `POST` | `/api/auth/change-password` | authentifié (soi-même) | Changer son mot de passe — au 1er login (active le compte), puis avec le mot de passe actuel |
| `POST` | `/api/auth/dev-token` | **publique** | Jeton de développement (mode dev, hors production uniquement) |
| `POST` | `/api/auth/login` | **publique** | Connexion d'un compte géré (matricule + code/mot de passe) |
| `POST` | `/api/auth/logout` | authentifié (soi-même) | Fermer sa session : le compte passe hors ligne (audité) |
| `POST` | `/api/auth/password-reset-request` | **publique** | Mot de passe oublié : demander un code provisoire à l'administration (sans session) |
| `GET` | `/api/auth/profile` | authentifié (soi-même) | Profil du compte connecté (nom, grade, rôles, photo) |
| `PATCH` | `/api/auth/profile` | authentifié (soi-même) | Modifier son profil : nom affiché et/ou photo (audité) |
| `POST` | `/api/auth/select-role` | authentifié (soi-même) | Choisir le rôle actif, ou passer à l'autre entité que le compte tient — nouveau jeton |

## Identité et habilitations — `/api/iam`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/iam/me` | authentifié (soi-même) | Profil de l'utilisateur courant + permissions résolues |
| `GET` | `/api/iam/permissions` | `users:view` | Catalogue des permissions |
| `GET` | `/api/iam/role-features` | authentifié (soi-même) | Matrice rôle → fonctionnalités (tout compte connecté) |
| `PATCH` | `/api/iam/role-features/{role}` | `users:update` | Activer/désactiver une fonctionnalité pour un rôle (Super Admin) |
| `GET` | `/api/iam/roles` | `users:view` | Catalogue des rôles et de leurs permissions |
| `GET` | `/api/iam/users` | `users:view` | Lister les utilisateurs (Admin/Super Admin) |
| `POST` | `/api/iam/users` | `users:create` | Créer un utilisateur (règles d'attribution appliquées côté serveur) |
| `DELETE` | `/api/iam/users/{id}` | `users:delete` | Supprimer un utilisateur |
| `PATCH` | `/api/iam/users/{id}` | `users:update` | Modifier un utilisateur (nom, grade, rôles) |
| `POST` | `/api/iam/users/{id}/active` | `users:update` | Activer/suspendre un compte (Super Admin) — activation forcée possible |
| `POST` | `/api/iam/users/{id}/reset-code` | `users:update` | Régénérer le code temporaire d'un compte |
| `GET` | `/api/iam/users/{id}/temp-code` | `users:view` | Consulter le code temporaire (Admin/Super Admin) |

## Feature flags — `/api/flags`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/flags` | authentifié (soi-même) | Lire la matrice des feature flags (tout compte connecté) |
| `PATCH` | `/api/flags/{key}` | `settings:update` | Activer/désactiver un module (Super Admin) — audité |

## Audit — `/api/audit`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/audit` | `audit:view` | Lister les entrées du journal d'audit (rôle Auditeur/Super Admin) |
| `GET` | `/api/audit/verify` | `audit:view` | Vérifier l'intégrité de la chaîne d'audit (tamper-evidence) |

## Domaine opérationnel — incidents, unités, hôpitaux, abris, morgue, équipement, référence

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/alert-level` | `alert_level:view` | Niveau d'alerte national courant (1 à 4), et la décision qui l'a fixé. |
| `PATCH` | `/api/alert-level` | `alert_level:update` | Changer le niveau d'alerte national — décision de commandement. |
| `GET` | `/api/catalog` | authentifié (soi-même) | Catalogue des modules opérationnels (inventaire, triage, ORSEC, …) — chaque section selon les droits du compte ; une section fermée est rendue vide |
| `GET` | `/api/comms/notices` | `comms:view` | Alertes adressées au compte connecté (incident déclaré dans sa région…) |
| `GET` | `/api/comms/responsables` | `comms:view` | Qui tient quoi — titulaire de chaque entité affectée et de chaque poste déployé |
| `GET` | `/api/dashboard/stats` | `dashboard:view` | Statistiques de commandement : évolution 30 j, gravité, bilan humain, saturation hospitalière, posture des unités |
| `GET` | `/api/deployable-posts` | `incidents:update` | Comptes déployables, avec leur affectation courante. |
| `GET` | `/api/equipment-parks/{id}/items` | `equipment:view` | Parc d'équipement d'une unité |
| `POST` | `/api/equipment-parks/{id}/items` | `equipment:create` | Ajouter un article — dans SON parc uniquement |
| `DELETE` | `/api/equipment-parks/{id}/items/{eid}` | `equipment:update` | Sortir un article du parc |
| `PATCH` | `/api/equipment-parks/{id}/items/{eid}` | `equipment:update` | Modifier un article — dans SON parc uniquement |
| `GET` | `/api/feed` | `incidents:view` | Fil des événements, du plus récent au plus ancien. |
| `GET` | `/api/floods/gauges` | `seismic:view` | Jauges du Maroc et leur dernier statut de crue (Flood Hub, proxy souverain, cache 15 min) |
| `GET` | `/api/floods/gauges/{id}/forecast` | `seismic:view` | Dernière prévision émise pour une jauge, avec ses seuils d'alerte |
| `GET` | `/api/floods/polygons/{id}` | `seismic:view` | Polygone d'inondation de Flood Hub (KML converti en GeoJSON) |
| `GET` | `/api/floods/status` | `seismic:view` | État du flux des crues (clé configurée, dernière relecture, dégradation, attribution) |
| `GET` | `/api/hospitals` | `hospinet:view` | Liste des hôpitaux |
| `POST` | `/api/hospitals` | `hospinet:create` | Créer un hôpital (audité) |
| `DELETE` | `/api/hospitals/{id}` | `hospinet:archive` | Retirer un établissement du réseau (audité) — seulement vide et libre |
| `PATCH` | `/api/hospitals/{id}` | `hospinet:update` | Mettre à jour un établissement — un responsable ne peut agir que sur le sien |
| `POST` | `/api/hospitals/{id}/deceased` | `hospinet:update` | Décès en établissement : annoncer le transfert du corps vers un site mortuaire — depuis SON établissement uniquement |
| `GET` | `/api/hospitals/{id}/wards` | `hospinet:view` | Services de soins d'un établissement |
| `POST` | `/api/hospitals/{id}/wards` | `hospinet:create` | Ouvrir un service de soins — dans SON établissement uniquement |
| `DELETE` | `/api/hospitals/{id}/wards/{wid}` | `hospinet:update` | Fermer un service de soins |
| `PATCH` | `/api/hospitals/{id}/wards/{wid}` | `hospinet:update` | Modifier un service de soins — dans SON établissement uniquement |
| `GET` | `/api/incident-types` | `incidents:view` | Catalogue paramétrable des types d'incident (libellés FR/AR/EN + icônes) |
| `POST` | `/api/incident-types` | `settings:update` | Enregistrer un nouveau type d'incident (Super Admin, audité) |
| `GET` | `/api/incidents` | `incidents:view` | Liste des incidents VISIBLES par le compte. |
| `POST` | `/api/incidents` | `incidents:create` | Déclarer un incident, ou ouvrir une mission (audité) — type validé contre le catalogue |
| `DELETE` | `/api/incidents/{id}` | `incidents:delete` | Supprimer définitivement un incident — SUPERADMIN uniquement. |
| `PATCH` | `/api/incidents/{id}` | `incidents:update` | Modifier ou archiver un incident (audité) |
| `POST` | `/api/incidents/{id}/closure` | `closure:update` | Valider la clôture (COIA, état-major général, Ministère de l'Intérieur) |
| `POST` | `/api/incidents/{id}/closure/proposal` | `closure:create` | Proposer la clôture de l'incident (PC tactique, PC FAR, opérations du PC opérationnel, Ministère de l'Intérieur), avec l'état du terrain |
| `POST` | `/api/incidents/{id}/closure/refusal` | `closure:update` | Renvoyer une clôture proposée, avec ce qui reste à faire |
| `POST` | `/api/incidents/{id}/command` | `command:create` | Activer un PC FAR pour cet incident (COIA) |
| `POST` | `/api/incidents/{id}/command/end` | `command:create` | Mettre fin au PC FAR (COIA) |
| `POST` | `/api/incidents/{id}/command/end-proposal` | `command:update` | Proposer la fin du PC FAR (son chef) : le COIA décide |
| `POST` | `/api/incidents/{id}/command/request` | `command:create` | Demander le dispositif militaire (Ministère de l'Intérieur) |
| `POST` | `/api/incidents/{id}/command/tactical` | `command:update` | Installer un PC tactique, avec son chef et sa zone (COIA, chef du PC FAR) |
| `GET` | `/api/incidents/{id}/deployments` | `incidents:view` | Postes déployés sur cette opération. |
| `POST` | `/api/incidents/{id}/deployments` | `incidents:update` | Déployer un poste sur l'opération. |
| `DELETE` | `/api/incidents/{id}/deployments/{matricule}` | `incidents:update` | Retirer un poste de l'opération, et le remplacer du même geste. |
| `POST` | `/api/incidents/{id}/posts` | `map_edit:create` | Poser un poste sur la carte d'une opération — Super Administrateur (audité) |
| `DELETE` | `/api/incidents/{id}/posts/{postId}` | `map_edit:delete` | Retirer un poste de la carte — Super Administrateur (audité) |
| `PATCH` | `/api/incidents/{id}/posts/{postId}` | `map_edit:update` | Déplacer ou renommer un poste — Super Administrateur (audité) |
| `POST` | `/api/incidents/{id}/reopening` | `closure:update` | Rouvrir un incident clos, avec un motif |
| `POST` | `/api/incidents/{id}/shares` | `unit_assignments:create` | Partager un moyen militaire avec les civils de l'incident (COIA, PC FAR) |
| `DELETE` | `/api/incidents/{id}/shares/{kind}/{means}` | `unit_assignments:update` | Ne plus partager un moyen militaire avec les civils de l'incident (COIA, PC FAR) |
| `GET` | `/api/incidents/{id}/standing` | `dash_incident:view` | Ce que l'opération tient encore, et ce qu'il en advient à la clôture |
| `POST` | `/api/incidents/{id}/sub-incidents` | `subincidents:create` | Rattacher un sous-incident (aléa secondaire) à un incident (audité) |
| `DELETE` | `/api/incidents/{id}/sub-incidents/{subId}` | `subincidents:archive` | Détacher un sous-incident (audité) |
| `PATCH` | `/api/incidents/{id}/sub-incidents/{subId}` | `subincidents:update` | Corriger un sous-incident : gravité, précision, lieu, bilan, intervenants (audité) |
| `GET` | `/api/incidents/{id}/victims` | `victims:view` | Victimes nommées d'un incident — dans son périmètre de visibilité |
| `POST` | `/api/incidents/{id}/victims` | `victims:create` | Ajouter une victime nommée (décédé, blessé, disparu) — dans son périmètre |
| `DELETE` | `/api/incidents/{id}/victims/{vid}` | `victims:update` | Retirer une victime nommée — tant qu'elle n'est pas affectée à une morgue, dans son périmètre |
| `PATCH` | `/api/incidents/{id}/victims/{vid}` | `victims:update` | Corriger une victime nommée — dans son périmètre |
| `POST` | `/api/incidents/{id}/victims/{vid}/morgue` | `victims:update` | Affecter un décédé à une morgue : le dossier s'ouvre là-bas, réception à confirmer — dans son périmètre |
| `GET` | `/api/leads/candidates` | `comms:view` | Comptes qu'on peut désigner responsable d'une capacité (commandant, directeur, responsable) |
| `GET` | `/api/morgues` | `morgue:view` | Sites mortuaires |
| `POST` | `/api/morgues` | `morgue:create` | Créer un site mortuaire fixe — de ville ou régional, rattaché à un établissement |
| `DELETE` | `/api/morgues/{id}` | `morgue:archive` | Retirer un site mortuaire (audité) — seulement vide |
| `PATCH` | `/api/morgues/{id}` | `morgue:update` | Mettre à jour un site mortuaire — le sien uniquement |
| `POST` | `/api/morgues/{id}/recall` | `morgue:view` | Replier une morgue mobile — vide de tout corps |
| `GET` | `/api/morgues/{id}/records` | `morgue:view` | Registre d'identification d'un site mortuaire |
| `POST` | `/api/morgues/{id}/records` | `morgue:create` | Admettre un corps sous référence provisoire — dans SON site uniquement |
| `PATCH` | `/api/morgues/{id}/records/{rid}` | `morgue:update` | Faire évoluer un dossier d'identification — dans SON site uniquement, mot de passe exigé (step-up) |
| `POST` | `/api/morgues/{id}/records/{rid}/receive` | `morgue:update` | Confirmer la réception d'un corps transféré — dans SON site uniquement |
| `POST` | `/api/morgues/{id}/records/{rid}/transfer` | `morgue:update` | Transférer un corps vers un autre site mortuaire — depuis SON site uniquement |
| `POST` | `/api/morgues/mobile` | `morgue_deployment:create` | Déployer une morgue mobile (conteneur réfrigéré) sur le terrain |
| `GET` | `/api/morgues/registry` | `morgue:view` | Registre mortuaire de tous les sites — par incident au besoin |
| `GET` | `/api/posts` | `map:view` | Postes posés sur la carte — ceux des opérations visibles par le compte |
| `GET` | `/api/reference` | authentifié (soi-même) | Données de référence : provinces, routes d'animation carte |
| `GET` | `/api/seismic/alert-config` | `seismic:view` | Configuration des alertes sismiques (seuils national/mondial, autorités notifiées) |
| `PATCH` | `/api/seismic/alert-config` | `settings:update` | Mettre à jour la configuration des alertes sismiques (audité) |
| `GET` | `/api/seismic/events` | `seismic:view` | Séismes récents (CSEM/EMSC, proxy souverain) — minmag & region (morocco\|world) |
| `GET` | `/api/seismic/notifications` | `seismic:view` | Historique des notifications SMS/e-mail envoyées aux autorités |
| `GET` | `/api/shelters` | `shelters:view` | Liste des abris d'hébergement — l'incident d'un abri rattaché hors de la portée du compte est tu (`incidentElsewhere`) |
| `POST` | `/api/shelters` | `shelters:create` | Ouvrir un abri (audité). |
| `DELETE` | `/api/shelters/{id}` | `shelters:archive` | Fermer et retirer un abri (audité) — seulement vide |
| `PATCH` | `/api/shelters/{id}` | `shelters:update` | Mettre à jour un abri — un responsable ne peut agir que sur le sien |
| `DELETE` | `/api/shelters/{id}/layout` | `shelters:update` | Retirer le plan composé d'un abri (audité) — la maquette revient à l'implantation type |
| `PUT` | `/api/shelters/{id}/layout` | `shelters:update` | Enregistrer le plan composé d'un abri (audité) — un responsable ne peut agir que sur le sien |
| `GET` | `/api/sitreps` | `missions:view` | Comptes rendus de situation, du plus récent au plus ancien — ceux de son entité pour un responsable. |
| `POST` | `/api/sitreps` | `missions:create` | Publier un compte rendu — IMMUABLE et numéroté une fois publié. |
| `GET` | `/api/sitreps/missing` | `missions:view` | Entités EN RETARD de compte rendu. |
| `POST` | `/api/sitreps/remind` | `missions:create` | Relancer le responsable d'une entité en retard de compte rendu. |
| `GET` | `/api/sub-incident-types` | `incidents:view` | Catalogue des sous-types + mapping par type d'incident principal |
| `GET` | `/api/units` | `teams:view` | Liste des unités visibles. |
| `POST` | `/api/units` | `teams:create` | Créer une unité (audité) |
| `DELETE` | `/api/units/{id}` | `units:archive` | Retirer une unité du réseau (audité) — seulement vide et libre |
| `PATCH` | `/api/units/{id}` | `units:update` | Mettre à jour une unité — un responsable ne peut agir que sur la sienne |
| `GET` | `/api/weather/cities` | `seismic:view` | Villes disponibles pour la météo |
| `GET` | `/api/weather/forecast` | `seismic:view` | Prévisions météo (Open-Meteo, proxy souverain) pour lat/lon |
| `GET` | `/api/weather/grid` | `seismic:view` | Grille de conditions actuelles (carte météo, proxy souverain) |
| `GET` | `/api/weather/grid-world` | `seismic:view` | Grille météo mondiale grossière (pas 10°, couverture planétaire de la carte) |

## Tableau de bord d'incident — `/api/incidents/{id}/dashboard`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/incidents/{id}/care-chain` | `dash_incident:view` | Chaîne de prise en charge d'UNE opération, éclatée en ses pièces. |
| `GET` | `/api/incidents/{id}/dashboard` | `dash_incident:view` | Tableau de bord d'UNE opération. |

## Missions — la boucle fermée (ADR 0007)

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/missions` | `missions:view` | Missions des incidents que le compte voit (filtres : incident, nature, état, encore ouvertes). |
| `POST` | `/api/missions` | `missions:create` | Émettre une mission (affectation, mise en œuvre, demande de moyen). |
| `GET` | `/api/missions/{id}` | `missions:view` | Une mission par son identifiant. |
| `POST` | `/api/missions/{id}/accept` | `missions:update` | Accuser réception — réservé au destinataire. |
| `POST` | `/api/missions/{id}/arrival` | `missions:update` | Confirmer l'arrivée d'une unité sur zone — réservé au PC tactique. |
| `POST` | `/api/missions/{id}/cancel` | `missions:update` | Annuler avec motif — réservé à celui qui l'a émise, à sa fonction, ou à un niveau au-dessus. |
| `POST` | `/api/missions/{id}/complete` | `missions:update` | Rendre compte de la mission accomplie — réservé au destinataire. |
| `POST` | `/api/missions/{id}/decline` | `missions:update` | Refuser avec motif — réservé au destinataire, et à une unité civile ou de la Gendarmerie Royale. |
| `POST` | `/api/missions/{id}/impediment` | `missions:update` | Signaler un empêchement, avec son motif — réservé au destinataire. |
| `POST` | `/api/missions/{id}/impediment/decision` | `missions:update` | Trancher sur un empêchement : maintenir l'ordre avec une consigne, ou relever l'unité. |
| `POST` | `/api/missions/{id}/milestone` | `missions:update` | Franchir un jalon (en route, sur zone, relève) — réservé au destinataire. |
| `POST` | `/api/missions/{id}/radio` | `missions:update` | Noter ce qu'une unité sans compte a répondu à la radio : reçu, en route, sur zone, fini. |
| `GET` | `/api/missions/inbox` | `missions:view` | Missions ouvertes attendant un geste de moi. |
| `GET` | `/api/missions/outbox` | `missions:view` | Missions ouvertes que j'ai émises — le suivi de mes ordres et de mes demandes. |

## Bons de travail — `/api/orders`

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/orders` | `workorders:view` | Les bons de travail que ce compte suit (filtrables) |
| `POST` | `/api/orders` | `workorders:create` | Ouvrir un bon de travail |
| `GET` | `/api/orders/{id}` | `workorders:view` | Détail d'un bon de travail |
| `PATCH` | `/api/orders/{id}` | `workorders:update` | Corriger un bon |
| `PATCH` | `/api/orders/{id}/assignee` | `workorders:update` | Désigner l'exécutant d'un bon |
| `PATCH` | `/api/orders/{id}/cancel` | `workorders:update` | Annuler un bon de travail (motif obligatoire) |
| `PATCH` | `/api/orders/{id}/status` | `workorders:update` | Faire avancer un bon |
| `GET` | `/api/orders/summary` | `workorders:view` | Indicateurs des bons que ce compte suit (ouverts, en cours, en retard) |

## Capacité NRBC — substances et panache (ADR 0005)

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `PATCH` | `/api/nrbc/incidents/{incidentId}` | `nrbc:update` | Identifier la nature du danger NRBC d'un incident, ou la corriger. |
| `GET` | `/api/nrbc/incidents/{incidentId}/substance` | `incidents:view` | Fiche de la substance identifiée sur un incident NRBC. |
| `GET` | `/api/nrbc/library` | `nrbc:view` | Bibliothèque de substances dangereuses — recherche et provenance (lot N-3). |
| `GET` | `/api/nrbc/plume` | `nrbc:view` | Panache chimique d'une hypothèse : un point, une substance, une ampleur, un vent (GeoJSON). |
| `GET` | `/api/nrbc/plume/{incidentId}` | `nrbc:view` | Panache chimique estimé d'un incident NRBC (GeoJSON). |
| `GET` | `/api/nrbc/substances` | `nrbc:view` | Catalogue des substances chimiques (table 1 de l'ERG 2024). |
| `GET` | `/api/nrbc/substances/{id}` | `nrbc:view` | Fiche opérationnelle d'une substance. |

## Suivi aérien — ADS-B (ADR 0004)

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/aviation/aircraft` | `aviation:view` | Aéronefs inscrits à la surveillance. |
| `POST` | `/api/aviation/aircraft` | `aviation:create` | Inscrire un aéronef à la surveillance. |
| `DELETE` | `/api/aviation/aircraft/{id}` | `aviation:delete` | Supprimer définitivement (superadmin uniquement). |
| `PATCH` | `/api/aviation/aircraft/{id}` | `aviation:update` | Modifier un aéronef inscrit. |
| `POST` | `/api/aviation/aircraft/{id}/archive` | `aviation:archive` | Archiver un aéronef (geste par défaut, réversible). |
| `POST` | `/api/aviation/aircraft/{id}/restore` | `aviation:archive` | Réactiver un aéronef archivé. |
| `GET` | `/api/aviation/states` | `aviation:view` | Positions courantes des seuls aéronefs inscrits. |

## Traceurs GPS — FMC920 (ADR 0008)

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/tracking/trackers` | `tracking:view` | Traceurs déclarés, avec leur dernière position connue. |
| `POST` | `/api/tracking/trackers` | `tracking:create` | Déclarer un traceur — sans quoi le boîtier n'est pas admis. |
| `DELETE` | `/api/tracking/trackers/{id}` | `tracking:delete` | Supprimer définitivement un traceur — SUPERADMIN uniquement. |
| `GET` | `/api/tracking/trackers/{id}` | `tracking:view` | Un traceur et sa trace récente. |
| `PATCH` | `/api/tracking/trackers/{id}` | `tracking:update` | Modifier le libellé, le rattachement, l'engagement, ou archiver. |
| `POST` | `/api/tracking/trackers/{id}/position` | authentifié (soi-même) | Verser la position de mon téléphone sur MON partage (application) — seul le compte du partage peut verser, et seulement sur un partage actif : un compte ne dit que sa propre position. |
| `GET` | `/api/tracking/trackers/mine` | authentifié (soi-même) | Le partage de position de MON compte (null si aucun n'est déclaré). |
| `POST` | `/api/tracking/trackers/mine` | authentifié (soi-même) | Ouvrir le partage de MA position, ou retrouver celui qui existe. |
| `DELETE` | `/api/tracking/trackers/mine/position` | authentifié (soi-même) | Arrêter de partager MA position : la dernière quitte la carte. |

## Communications — canaux, messages, temps réel, pièces jointes

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/comms` | `comms:view` | Les canaux où ce compte entre, et les invitations qui l'attendent |
| `POST` | `/api/comms/attachments` | `comms:view` | Verser un fichier (image, vidéo, document) avant de le joindre à un message |
| `GET` | `/api/comms/attachments/{id}` | `comms:view` | Télécharger un fichier joint à un canal que ce compte lit |
| `GET` | `/api/comms/channels/{id}` | `comms:view` | Le fil d'un canal : ses derniers messages, ses membres, jusqu'où chacun a lu |
| `POST` | `/api/comms/channels/{id}/flash` | `flash:create` | Envoyer un message Flash, que chacun dans le canal doit accuser (audité) |
| `POST` | `/api/comms/channels/{id}/messages` | `comms:view` | Écrire dans un canal (audité) |
| `DELETE` | `/api/comms/channels/{id}/messages/{messageId}` | `comms:view` | Supprimer un message que l'on a écrit (audité) |
| `POST` | `/api/comms/channels/{id}/messages/{messageId}/ack` | `comms:view` | Accuser réception d'un message Flash (audité) |
| `GET` | `/api/comms/channels/{id}/messages/{messageId}/acks` | `comms:view` | Qui a accusé un message Flash, et qui manque |
| `POST` | `/api/comms/channels/{id}/messages/{messageId}/share` | `comms:view` | Porter un message d'un canal militaire dans le canal commun de l'incident (audité) |
| `POST` | `/api/comms/channels/{id}/receipts` | `comms:view` | Dire jusqu'où l'on a reçu, ou lu (non journalisé) |
| `POST` | `/api/comms/channels/{id}/typing` | `comms:view` | Signaler qu'on écrit, dans une conversation directe ou un canal privé (transitoire, non journalisé) |
| `POST` | `/api/comms/direct/{matricule}` | `comms:view` | Ouvrir la conversation directe avec un compte, ou la retrouver |
| `GET` | `/api/comms/directory` | `comms:view` | Les comptes que l'on peut joindre, avec leur fonction, leur région et leur opération |
| `GET` | `/api/comms/presence` | `comms:view` | Comptes actuellement connectés. |
| `POST` | `/api/comms/private` | `comms:view` | Ouvrir un canal privé et y inviter (audité) |
| `PATCH` | `/api/comms/private/{id}` | `comms:view` | Renommer un canal privé que l'on tient (audité) |
| `POST` | `/api/comms/private/{id}/answer` | `comms:view` | Accepter ou décliner une invitation (audité) |
| `POST` | `/api/comms/private/{id}/close` | `comms:view` | Fermer un canal privé que l'on tient (audité) |
| `POST` | `/api/comms/private/{id}/invitations` | `comms:view` | Inviter dans un canal privé que l'on tient (audité) |
| `POST` | `/api/comms/private/{id}/leave` | `comms:view` | Quitter un canal privé (audité) |
| `DELETE` | `/api/comms/private/{id}/members/{matricule}` | `comms:view` | Retirer un membre d'un canal privé que l'on tient, ou reprendre une invitation (audité) |
| `GET` | `/api/comms/search` | `comms:view` | Chercher un message dans tous les canaux que ce compte lit |
| `GET` | `/api/comms/stream` | `comms:view` | Flux temps réel des communications (Server-Sent Events). |
| `GET` | `/api/comms/voice` | `comms:view` | Où l'on parle en ce moment, parmi les canaux que ce compte lit, avec les serveurs STUN/TURN à utiliser |
| `POST` | `/api/comms/voice/{channelId}/join` | `comms:view` | Entrer dans la salle vocale d'un canal (audité) |
| `POST` | `/api/comms/voice/{channelId}/leave` | `comms:view` | Sortir d'une salle vocale (audité). Sans effet pour une session qui n'y est plus. |
| `POST` | `/api/comms/voice/{channelId}/mute` | `comms:view` | Dire aux autres participants qu'on a coupé ou rouvert son micro — 409 hors de la salle |
| `POST` | `/api/comms/voice/{channelId}/signal` | `comms:view` | Relayer un message de mise en relation WebRTC à un autre participant de la salle (transitoire, non journalisé) |

## roster

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/field-hospitals/{holderId}/members` | `hospinet:view` | Liste nominative d'un hôpital de campagne (personnes, disponibilités, engagements, historique) — un responsable ne lit que la sienne |
| `POST` | `/api/field-hospitals/{holderId}/members` | `hospinet:update` | Inscrire une personne dans la liste nominative d'un hôpital de campagne |
| `DELETE` | `/api/field-hospitals/{holderId}/members/{memberId}` | `hospinet:update` | Retirer une personne de la liste nominative d'un hôpital de campagne |
| `PATCH` | `/api/field-hospitals/{holderId}/members/{memberId}` | `hospinet:update` | Modifier une personne d'un hôpital de campagne : ses champs, sa disponibilité, ou la muter dans une entité de même nature (`holderId`) |
| `GET` | `/api/field-hospitals/{holderId}/vehicles` | `hospinet:view` | Parc de véhicules d'un hôpital de campagne (immatriculations, états, engagements, historique) |
| `POST` | `/api/field-hospitals/{holderId}/vehicles` | `hospinet:update` | Inscrire un véhicule dans le parc d'un hôpital de campagne — dans SON entité pour un responsable |
| `DELETE` | `/api/field-hospitals/{holderId}/vehicles/{vehicleId}` | `hospinet:update` | Retirer un véhicule du parc d'un hôpital de campagne |
| `PATCH` | `/api/field-hospitals/{holderId}/vehicles/{vehicleId}` | `hospinet:update` | Modifier un véhicule d'un hôpital de campagne : ses champs, son état, ou le réaffecter à une entité de même nature (`holderId`) |
| `GET` | `/api/hospitals/{holderId}/members` | `hospinet:view` | Liste nominative d'un hôpital (personnes, disponibilités, engagements, historique) — un responsable ne lit que la sienne |
| `POST` | `/api/hospitals/{holderId}/members` | `hospinet:create` | Inscrire une personne dans la liste nominative d'un hôpital |
| `DELETE` | `/api/hospitals/{holderId}/members/{memberId}` | `hospinet:update` | Retirer une personne de la liste nominative d'un hôpital |
| `PATCH` | `/api/hospitals/{holderId}/members/{memberId}` | `hospinet:update` | Modifier une personne d'un hôpital : ses champs, sa disponibilité, ou la muter dans une entité de même nature (`holderId`) |
| `GET` | `/api/hospitals/{holderId}/vehicles` | `hospinet:view` | Parc de véhicules d'un hôpital (immatriculations, états, engagements, historique) |
| `POST` | `/api/hospitals/{holderId}/vehicles` | `hospinet:create` | Inscrire un véhicule dans le parc d'un hôpital — dans SON entité pour un responsable |
| `DELETE` | `/api/hospitals/{holderId}/vehicles/{vehicleId}` | `hospinet:update` | Retirer un véhicule du parc d'un hôpital |
| `PATCH` | `/api/hospitals/{holderId}/vehicles/{vehicleId}` | `hospinet:update` | Modifier un véhicule d'un hôpital : ses champs, son état, ou le réaffecter à une entité de même nature (`holderId`) |
| `GET` | `/api/morgues/{holderId}/members` | `morgue:view` | Liste nominative d'un site mortuaire (personnes, disponibilités, engagements, historique) — un responsable ne lit que la sienne |
| `POST` | `/api/morgues/{holderId}/members` | `morgue:create` | Inscrire une personne dans la liste nominative d'un site mortuaire |
| `DELETE` | `/api/morgues/{holderId}/members/{memberId}` | `morgue:update` | Retirer une personne de la liste nominative d'un site mortuaire |
| `PATCH` | `/api/morgues/{holderId}/members/{memberId}` | `morgue:update` | Modifier une personne d'un site mortuaire : ses champs, sa disponibilité, ou la muter dans une entité de même nature (`holderId`) |
| `GET` | `/api/morgues/{holderId}/vehicles` | `morgue:view` | Parc de véhicules d'un site mortuaire (immatriculations, états, engagements, historique) |
| `POST` | `/api/morgues/{holderId}/vehicles` | `morgue:create` | Inscrire un véhicule dans le parc d'un site mortuaire — dans SON entité pour un responsable |
| `DELETE` | `/api/morgues/{holderId}/vehicles/{vehicleId}` | `morgue:update` | Retirer un véhicule du parc d'un site mortuaire |
| `PATCH` | `/api/morgues/{holderId}/vehicles/{vehicleId}` | `morgue:update` | Modifier un véhicule d'un site mortuaire : ses champs, son état, ou le réaffecter à une entité de même nature (`holderId`) |
| `GET` | `/api/shelters/{holderId}/members` | `shelters:view` | Liste nominative d'un abri (personnes, disponibilités, engagements, historique) — un responsable ne lit que la sienne |
| `POST` | `/api/shelters/{holderId}/members` | `shelters:create` | Inscrire une personne dans la liste nominative d'un abri |
| `DELETE` | `/api/shelters/{holderId}/members/{memberId}` | `shelters:update` | Retirer une personne de la liste nominative d'un abri |
| `PATCH` | `/api/shelters/{holderId}/members/{memberId}` | `shelters:update` | Modifier une personne d'un abri : ses champs, sa disponibilité, ou la muter dans une entité de même nature (`holderId`) |
| `GET` | `/api/shelters/{holderId}/vehicles` | `shelters:view` | Parc de véhicules d'un abri (immatriculations, états, engagements, historique) |
| `POST` | `/api/shelters/{holderId}/vehicles` | `shelters:create` | Inscrire un véhicule dans le parc d'un abri — dans SON entité pour un responsable |
| `DELETE` | `/api/shelters/{holderId}/vehicles/{vehicleId}` | `shelters:update` | Retirer un véhicule du parc d'un abri |
| `PATCH` | `/api/shelters/{holderId}/vehicles/{vehicleId}` | `shelters:update` | Modifier un véhicule d'un abri : ses champs, son état, ou le réaffecter à une entité de même nature (`holderId`) |
| `GET` | `/api/units/{holderId}/members` | `personnel:view` | Liste nominative d'une unité (personnes, disponibilités, engagements, historique) — un responsable ne lit que la sienne |
| `POST` | `/api/units/{holderId}/members` | `personnel:create` | Inscrire une personne dans la liste nominative d'une unité |
| `DELETE` | `/api/units/{holderId}/members/{memberId}` | `personnel:update` | Retirer une personne de la liste nominative d'une unité |
| `PATCH` | `/api/units/{holderId}/members/{memberId}` | `personnel:update` | Modifier une personne d'une unité : ses champs, sa disponibilité, ou la muter dans une entité de même nature (`holderId`) |
| `GET` | `/api/units/{holderId}/vehicles` | `equipment:view` | Parc de véhicules d'une unité (immatriculations, états, engagements, historique) |
| `POST` | `/api/units/{holderId}/vehicles` | `equipment:create` | Inscrire un véhicule dans le parc d'une unité — dans SON entité pour un responsable |
| `DELETE` | `/api/units/{holderId}/vehicles/{vehicleId}` | `equipment:update` | Retirer un véhicule du parc d'une unité |
| `PATCH` | `/api/units/{holderId}/vehicles/{vehicleId}` | `equipment:update` | Modifier un véhicule d'une unité : ses champs, son état, ou le réaffecter à une entité de même nature (`holderId`) |

## field-hospitals

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/field-hospitals` | `hospinet:view` | Hôpitaux de campagne ouverts de la station (opérationnels ou en montée en puissance), par nom |
| `POST` | `/api/field-hospitals` | `field_deployment:create` | Déployer un hôpital de campagne autonome, sans établissement de rattachement |
| `DELETE` | `/api/field-hospitals/{fid}` | `hospinet:archive` | Retirer la fiche d'un hôpital de campagne autonome saisie par erreur |
| `PATCH` | `/api/field-hospitals/{fid}` | `hospinet:update` | Modifier un hôpital de campagne autonome : ses champs, son occupation, ou son état (replier, rouvrir) |
| `POST` | `/api/field-hospitals/{fid}/deceased` | `hospinet:update` | Décès dans un hôpital de campagne : annoncer le transfert du corps vers un site mortuaire |
| `PATCH` | `/api/field-hospitals/{fid}/deployment` | `field_deployment:create` | Suivre un hôpital de campagne qu'on déploie : le replier, le rouvrir, le rattacher à une opération, désigner son directeur |
| `GET` | `/api/field-hospitals/{fid}/record` | `hospinet:view` | Un hôpital de campagne, rattaché ou autonome, avec son historique — le sien pour son responsable |
| `PATCH` | `/api/field-hospitals/{fid}/record` | `hospinet:update` | Tenir un hôpital de campagne : ses champs, son occupation, son état (replier, rouvrir) |
| `GET` | `/api/field-hospitals/{fid}/stock` | `hospinet:view` | Stock d'un hôpital de campagne : ses articles, ce qui manque d'abord, et ses derniers bons |
| `POST` | `/api/field-hospitals/{fid}/stock` | `hospinet:update` | Ajouter un article, son seuil et ce qu'il y en a déjà |
| `DELETE` | `/api/field-hospitals/{fid}/stock/{itemId}` | `hospinet:update` | Retirer un article épuisé ; ses bons restent au journal |
| `PATCH` | `/api/field-hospitals/{fid}/stock/{itemId}` | `hospinet:update` | Changer le nom, la famille, l'unité ou le seuil d'un article ; sa quantité bouge par un bon |
| `POST` | `/api/field-hospitals/{fid}/stock/slips` | `hospinet:update` | Établir un bon : reçu, utilisé, cédé ou compté, sur un ou plusieurs articles |
| `GET` | `/api/field-hospitals/standalone` | `hospinet:view` | Hôpitaux de campagne autonomes (sans établissement de rattachement), repliés compris, avec ce que le compte peut y faire |
| `GET` | `/api/hospitals/{id}/field-hospitals` | `hospinet:view` | Hôpitaux de campagne d'un établissement, repliés compris, avec leur historique et ce que le compte peut y faire |
| `POST` | `/api/hospitals/{id}/field-hospitals` | `field_deployment:create` | Déployer un hôpital de campagne rattaché à un établissement — le sien pour un Responsable Hôpital |
| `DELETE` | `/api/hospitals/{id}/field-hospitals/{fid}` | `hospinet:archive` | Retirer la fiche d'un hôpital de campagne saisie par erreur (un repli se fait par l'état) |
| `PATCH` | `/api/hospitals/{id}/field-hospitals/{fid}` | `hospinet:update` | Modifier un hôpital de campagne : ses champs, son occupation, ou son état (replier, rouvrir) |

## triage

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/triage` | `triage:view` | Tableau du triage : points de tri et fiches des victimes |
| `POST` | `/api/triage/points` | `triage:create` | Ouvrir un point de tri pour un incident, ou à l'entrée de son hôpital de campagne |
| `DELETE` | `/api/triage/points/{id}` | `triage:delete` | Retirer un point ouvert par erreur — 409 s'il a des fiches ; Super Administrateur seulement |
| `PATCH` | `/api/triage/points/{id}` | `triage:update` | Renommer, fermer ou rouvrir un point de tri |
| `POST` | `/api/triage/victims` | `triage:create` | Enregistrer une victime triée — 409 si l'étiquette est déjà prise ou le point fermé |
| `DELETE` | `/api/triage/victims/{id}` | `triage:delete` | Retirer une fiche (saisie en double) — Super Administrateur seulement |
| `DELETE` | `/api/triage/victims/{id}/bed` | `triage:update` | Retirer la demande de lit, ou rendre le lit réservé, avant le départ |
| `POST` | `/api/triage/victims/{id}/bed` | `triage:update` | Demander un lit pour une victime ; remplace une demande restée sans réponse |
| `POST` | `/api/triage/victims/{id}/bed/answer` | `triage:view` | Réserver le lit demandé, ou refuser en disant pourquoi — le responsable de l'établissement sollicité |
| `GET` | `/api/triage/victims/{id}/beds` | `triage:update` | Où envoyer cette victime : les établissements qui ont un lit libre, le plus indiqué d'abord |
| `POST` | `/api/triage/victims/{id}/morgue` | `triage:view` | Confier un mort à une morgue : décès constaté à un point de tri, ou survenu dans l'établissement qui soigne la victime |
| `POST` | `/api/triage/victims/{id}/move` | `triage:view` | Faire avancer une victime : départ, arrivée, retour, admission sur place, sortie |
| `POST` | `/api/triage/victims/{id}/retriage` | `triage:update` | Retrier une victime qui n'est pas encore à l'hôpital — 409 une fois admise ou laissée libre |

## assistant

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `POST` | `/api/assistant/briefing-draft` | `logbook:create` | Rédaction d'un briefing : les mêmes faits, en phrases |
| `POST` | `/api/assistant/copilot` | `assistant:view` | Question au Copilot, réponse au fil de l'eau |
| `POST` | `/api/assistant/hospinet-summary` | `hospinet:view` | Synthèse de la situation hospitalière (Hospinet) |
| `POST` | `/api/assistant/hospital-justification` | `hospinet:view` | Justification des trois établissements proposés pour une évacuation |
| `POST` | `/api/assistant/incident-draft` | `incidents:create` | Brouillon d'incident : rédaction à partir des champs saisis, ou reformulation |
| `GET` | `/api/assistant/models` | `assistant:view` | Modèles installés sur le runtime de la station |
| `GET` | `/api/assistant/settings` | `settings:view` | Réglages de l'assistant pour la station (modèle, température, consigne du Copilot) |
| `PUT` | `/api/assistant/settings` | `settings:update` | Modifier les réglages de l'assistant pour la station |
| `GET` | `/api/assistant/status` | `assistant:view` | État de l'assistant : runtime joignable, modèle employé, ce que le compte peut régler |
| `POST` | `/api/assistant/warm` | `assistant:view` | Préchauffe le modèle de la station (rien n'attend ce préchauffage) |

## transport

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/transport/movements` | `dispatch:view` | Mouvements de transport des incidents que le compte voit : en route d'abord, puis prévus, puis arrivés et annulés, avec leur avancement et leur position du moment |
| `POST` | `/api/transport/movements` | `dispatch:create` | Inscrire un mouvement pour un incident visible, prévu ou parti à l'instant — 404 si l'incident ou un véhicule est inconnu |
| `PATCH` | `/api/transport/movements/{id}` | `dispatch:update` | Modifier un mouvement prévu ou en route — 409 s'il est arrivé ou annulé, ou pour la durée d'un mouvement déjà parti |
| `POST` | `/api/transport/movements/{id}/arrive` | `dispatch:update` | Arrivée d'un mouvement en route — 409 s'il n'est pas en route |
| `POST` | `/api/transport/movements/{id}/cancel` | `dispatch:update` | Annuler un mouvement prévu ou en route, motif à l'appui — 409 s'il est arrivé ou déjà annulé |
| `POST` | `/api/transport/movements/{id}/depart` | `dispatch:update` | Départ d'un mouvement prévu : le serveur fixe l'heure de départ et l'arrivée prévue — 409 s'il n'est pas prévu |
| `POST` | `/api/transport/movements/{id}/report` | `dispatch:update` | Point de situation d'un mouvement en route : position, temps restant, observation — 409 s'il n'est pas en route |

## tracings

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/tracings` | `tracings:view` | Les périmètres, barrages et itinéraires des opérations que ce compte voit |
| `POST` | `/api/tracings` | `tracings:create` | Tracer un périmètre, un barrage ou un itinéraire |
| `DELETE` | `/api/tracings/{id}` | `tracings:update` | Effacer un tracé seulement prévu |
| `PATCH` | `/api/tracings/{id}` | `tracings:update` | Modifier un tracé, ou le déplacer |
| `POST` | `/api/tracings/{id}/lift` | `tracings:update` | Lever un tracé en place |
| `POST` | `/api/tracings/{id}/place` | `tracings:update` | Dire qu'un tracé prévu est en place sur le terrain |

## directory

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/directory/means` | `equipment:view` | Tous les véhicules et tout le matériel des parcs de la station, avec ce qui est engagé |
| `GET` | `/api/directory/means/vehicles/{id}` | `equipment:view` | La fiche d'un véhicule : son histoire et ses engagements — 404 si inconnu |
| `GET` | `/api/directory/people` | `personnel:view` | Toutes les personnes de la station (unités, hôpitaux, abris, morgues) avec leur engagement en cours |
| `GET` | `/api/directory/people/{id}` | `personnel:view` | La fiche d'une personne : son histoire et ses engagements — 404 si inconnue ou hors de l'unité du lecteur |

## engagements

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/engagements` | `assignments:view` | Le registre des engagements des incidents que le compte voit : ouverts (la relève d'abord), puis clos |
| `POST` | `/api/engagements` | `assignments:create` | Engager des personnes, des véhicules ou du matériel sur un incident ouvert — tout le lot, ou rien |
| `POST` | `/api/engagements/release` | `assignments:update` | Libérer des engagements : les personnes et véhicules reviennent (disponible, repos ou maintenance), le matériel rentre au parc |

## inventory

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/inventory/movements` | `equipment:view` | Journal des mouvements de stock des parcs d'équipement, du plus récent au plus ancien (500 au plus) |
| `POST` | `/api/inventory/movements` | `equipment:create` | Inscrire un mouvement de stock (entrée, sortie, transfert, correction) et faire varier le stock du parc |

## orsec

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/orsec` | `orsec:view` | Tableau ORSEC : activation du plan, organisation, permanence, main courante |
| `POST` | `/api/orsec/activation` | `orsec:update` | Déclencher ou lever le plan ORSEC (inscrit dans la main courante) — 409 si l'état est déjà celui demandé |
| `POST` | `/api/orsec/decisions` | `orsec:create` | Consigner une décision dans la main courante (ajout seul : ni modification ni suppression) |
| `PUT` | `/api/orsec/duty` | `orsec_roster:update` | Remplacer la liste des officiers de permanence (liste complète) |
| `PUT` | `/api/orsec/organisation` | `orsec_roster:update` | Remplacer l'organigramme du commandement (liste complète) |

## analytics

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/analytics` | `analytics:view` | Retour d'expérience sur treize mois : ce qui revient par région et par nature, les mois et les heures, le délai de chaque étape, la durée des opérations, et chaque opération que le compte voit, avec ce qu'on en a retenu |

## anticipation

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/anticipation/forecast` | `seismic:view` | Prévision d'une région, province par province et oued par oued, avec les seuils |
| `GET` | `/api/anticipation/projections` | `seismic:view` | Où vont les lits, la réanimation, les abris et les morgues au rythme des douze dernières heures — chaque série selon les droits du compte |
| `GET` | `/api/anticipation/quakes` | `seismic:view` | Séismes du Maroc et de ses abords sur trente jours, avec le chef-lieu le plus proche et l'intensité qui y est estimée |
| `GET` | `/api/anticipation/quakes/{id}` | `seismic:view` | Ce qu'un séisme a pu toucher (provinces, moyens lisibles par le compte, opérations proches) et la probabilité de répliques |
| `GET` | `/api/anticipation/watch` | `seismic:view` | Tableau de vigilance : sept aléas, douze régions, sept jours — le niveau, la mesure qui le donne, les moyens et les plans de la région (selon les droits du compte), ce qui manque et ce qui a changé |

## plans

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/plans` | `plans:view` | Registre des plans : les déclenchés d'abord, puis par état et par nom |
| `POST` | `/api/plans` | `plans:create` | Inscrire un plan (brouillon par défaut) — une action au moins pour l'inscrire en vigueur |
| `DELETE` | `/api/plans/{id}` | `plans:delete` | Retirer un plan (inscription en double) — Super Administrateur seulement |
| `PATCH` | `/api/plans/{id}` | `plans:create` | Modifier le contenu d'un plan en brouillon ou en révision — 409 en vigueur ou expiré |
| `POST` | `/api/plans/{id}/actions/{actionId}` | `plans:view` | Cocher une action d'un plan déclenché, ou la décocher — 403 si elle revient à une autre fonction |
| `POST` | `/api/plans/{id}/activation` | `orsec:update` | Déclencher un plan en vigueur, pour une opération ou à titre préventif, ou le lever — 409 si déjà dans cet état |
| `POST` | `/api/plans/{id}/status` | `plans:update` | Faire changer un plan d'état — 409 si le passage n'est pas permis, si le plan est déclenché, ou s'il n'a ni action ni territoire |

## capacity

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/capacity/history` | authentifié (soi-même) | Relevés de capacité de la station (lits, abris, morgues, unités, personnel, véhicules) sur une durée — chaque série selon les droits du compte ; une série fermée est absente ; un compte civil ne reçoit que la part des moyens civils |

## damage

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/damage` | `damage:view` | Relevé des dommages des opérations que le compte voit, la dernière évaluation d'abord |
| `POST` | `/api/damage` | `damage:create` | Ouvrir une fiche d'évaluation sur une opération en cours (l'évaluateur est le compte de la session) — 409 si l'opération est close |
| `DELETE` | `/api/damage/{id}` | `damage:delete` | Retirer une fiche (saisie en double) — Super Administrateur seulement |
| `PATCH` | `/api/damage/{id}` | `damage:update` | Réévaluer une fiche : l'évaluation en vigueur passe dans l'historique — 404 si la fiche n'existe pas |
| `POST` | `/api/damage/{id}/repair` | `workorders:create` | Ouvrir le bon de travail qui remet ce lieu en état — 409 si un travail y est déjà en cours, ou si l'opération est close |
| `PUT` | `/api/damage/{id}/site` | `damage:update` | Corriger ce qu'est une fiche, son point ou son opération, sans toucher au constat |

## shelters

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/arrivals` | `shelters:view` | Les personnes que le terrain envoie aux abris, pour les opérations que le compte voit |
| `POST` | `/api/arrivals` | `damage:update` ou `dispatch:update` | Orienter des familles vers un abri |
| `POST` | `/api/arrivals/{id}/close` | `shelters:view` | Dire que ceux qui manquent ne viendront plus |
| `GET` | `/api/shelters/{id}/families` | `shelters:view` | Le registre des familles d'un abri : présentes, parties, annoncées par un autre abri |
| `POST` | `/api/shelters/{id}/families` | `shelters:update` | Inscrire une famille qui arrive, déjà hébergée, ou annoncée par un autre abri |
| `PATCH` | `/api/shelters/{id}/families/{fid}` | `shelters:update` | Corriger la fiche d'une famille présente ; le nombre d'hébergés suit |
| `POST` | `/api/shelters/{id}/families/{fid}/departure` | `shelters:update` | Enregistrer le départ d'une famille, et où elle va |

## relatives

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/relatives` | `relatives:view` | Les familles qui cherchent quelqu'un, et ce que les registres proposent |
| `POST` | `/api/relatives` | `relatives:create` | Inscrire la demande d'une famille : qui appelle, qui elle cherche |
| `PATCH` | `/api/relatives/{id}` | `relatives:update` | Corriger qui rappeler ou qui l'on cherche ; la recherche repart |
| `POST` | `/api/relatives/{id}/call` | `relatives:update` | Noter un appel à la famille |
| `POST` | `/api/relatives/{id}/close` | `relatives:update` | Fermer sans rappel : la famille l'a retrouvée, elle renonce, ou c'était une erreur |
| `POST` | `/api/relatives/{id}/reopen` | `relatives:update` | Rouvrir une demande fermée |
| `POST` | `/api/relatives/{id}/verdict` | `relatives:update` | Dire si une trace proposée est la personne cherchée |
| `POST` | `/api/relatives/search` | `relatives:create` | Chercher sans rien inscrire (audité) : le nom part dans le corps de la requête, jamais dans l'adresse |

## signals

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/signals` | `signals:view` | Signalements du compte et de son territoire : ceux à trancher d'abord |
| `POST` | `/api/signals` | `signals:create` | Signaler un événement à confirmer |
| `POST` | `/api/signals/{id}/attachment` | `signals:update` | Rattacher à un incident déjà ouvert : c'est le même événement |
| `POST` | `/api/signals/{id}/confirmation` | `signals:update` | Confirmer : le signalement devient un incident, avec son canal et ses alertes |
| `POST` | `/api/signals/{id}/rejection` | `signals:update` | Écarter, avec la raison que lira celui qui a signalé |

## points

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/points` | `reports:view` | Synthèses et points de situation des opérations que ce compte voit, du plus récent au plus ancien |
| `POST` | `/api/points` | `reports:create` | Publier une synthèse au COIA ou un point de situation aux autorités civiles |

## releases

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/releases` | `releases:view` | Les communiqués des opérations que ce compte voit, avec ce qu'il peut faire de chacun |
| `POST` | `/api/releases` | `releases:create` | Rédiger un communiqué, ou le rectificatif d'un communiqué diffusé |
| `PATCH` | `/api/releases/{id}` | `releases:create` | Modifier un brouillon |
| `POST` | `/api/releases/{id}/approve` | `releases:update` | Approuver : le Wali de la région |
| `POST` | `/api/releases/{id}/check` | `releases:update` | Vérifier pour les militaires : le texte part au Wali |
| `POST` | `/api/releases/{id}/drop` | `releases:create` | Abandonner un brouillon ; il reste au registre |
| `POST` | `/api/releases/{id}/issue` | `releases:create` | Dire qu'un communiqué approuvé est diffusé, et par où |
| `POST` | `/api/releases/{id}/recall` | `releases:create` | Reprendre un communiqué parti et non diffusé : il refera tout le chemin |
| `POST` | `/api/releases/{id}/return` | `releases:update` | Renvoyer à la Cellule communication, avec ce qu'il faut changer |
| `POST` | `/api/releases/{id}/send` | `releases:create` | Envoyer un brouillon : aux militaires si le texte en parle ou si la Cellule le demande, sinon au Wali |

## sketches

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/sketches` | `sketches:view` | Les croquis que ce compte voit sur la carte |
| `POST` | `/api/sketches` | `sketches:create` | Dessiner un point, un trait, une flèche, une zone, un cercle ou un texte |
| `DELETE` | `/api/sketches/{id}` | `sketches:update` | Effacer un croquis |
| `PATCH` | `/api/sketches/{id}` | `sketches:update` | Reprendre un croquis : sa forme, son nom, sa couleur, qui le lit |

## logbook

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/incidents/{incidentId}/logbook` | `logbook:view` | La main courante d'une opération, de la ligne la plus récente à la plus ancienne |
| `POST` | `/api/incidents/{incidentId}/logbook` | `logbook:create` | Inscrire un événement ou une action, à l'heure où cela a eu lieu |
| `PATCH` | `/api/incidents/{incidentId}/logbook/{id}` | `logbook:update` | Corriger une ligne, ou changer qui la lit |
| `POST` | `/api/incidents/{incidentId}/logbook/{id}/strike` | `logbook:update` | Rayer une ligne, avec son motif |

## briefings

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/briefings` | `logbook:view` | Le dernier briefing de chaque opération, sans son texte |
| `GET` | `/api/incidents/{incidentId}/briefings` | `logbook:view` | Les briefings d'une opération, du plus récent au plus ancien |
| `POST` | `/api/incidents/{incidentId}/briefings` | `logbook:create` | Signer un briefing |
| `POST` | `/api/incidents/{incidentId}/briefings/{id}/give` | `logbook:update` | Donner une version du briefing à l'autre côté |
| `POST` | `/api/incidents/{incidentId}/briefings/{id}/withdraw` | `logbook:update` | Retirer un briefing, avec son motif |

## exercises

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/exercises` | `exercises:view` | Les exercices de la station, et celui qui est ouvert |
| `POST` | `/api/exercises` | `exercises:create` | Ouvrir un exercice |
| `DELETE` | `/api/exercises/{id}` | `exercises:update` | Effacer un exercice fermé, avec tout ce qui s'y est passé |
| `POST` | `/api/exercises/{id}/close` | `exercises:update` | Fermer l'exercice, avec ce qu'on en retient |
| `POST` | `/api/exercises/{id}/enter` | `exercises:view` | Entrer dans l'exercice ouvert, avec son rôle du moment |
| `POST` | `/api/exercises/{id}/reopen` | `exercises:update` | Rouvrir un exercice là où il s'était arrêté |

## scenarios

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/scenarios` | `scenarios:view` | Registre des scénarios : le travail en cours d'abord, l'archive à la fin ; chacun avec son épreuve des moyens |
| `POST` | `/api/scenarios` | `scenarios:create` | Inscrire un scénario (brouillon) — la province et la région se déduisent du point |
| `DELETE` | `/api/scenarios/{id}` | `scenarios:delete` | Retirer un scénario (inscription en double) — Super Administrateur seulement |
| `PATCH` | `/api/scenarios/{id}` | `scenarios:create` | Modifier l'hypothèse — changer l'aléa, le lieu ou les paramètres RETIRE le résultat |
| `POST` | `/api/scenarios/{id}/lesson` | `scenarios:create` | Écrire la leçon — le scénario devient « exploité » ; 409 s'il n'a pas de résultat |
| `POST` | `/api/scenarios/{id}/link` | `scenarios:create` | Relier ce que la leçon a fait écrire : un plan, un exercice |
| `POST` | `/api/scenarios/{id}/result` | `scenarios:create` | Enregistrer le résultat d'un calcul — le scénario devient « calculé » |
| `POST` | `/api/scenarios/{id}/status` | `scenarios:update` | Archiver un scénario, ou le rouvrir là où il en était — 409 si l'état se prend par un autre geste |
| `GET` | `/api/scenarios/trial` | `scenarios:view` | Épreuve des moyens d'un bilan posé, hors de toute fiche : ce qu'une région aurait à fournir, où sont ses moyens, et quelles régions peuvent la renforcer |

## ics

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/ics` | `ics:view` | Formulaires ICS des incidents que le compte voit, le dernier modifié d'abord |
| `POST` | `/api/ics` | `ics:create` | Ouvrir un formulaire ICS pour un incident visible (en brouillon) — 404 si l'incident est inconnu ou hors de portée |
| `DELETE` | `/api/ics/{id}` | `ics:delete` | Retirer un formulaire (ouvert en double ou par erreur) — Super Administrateur seulement |
| `PATCH` | `/api/ics/{id}` | `ics:update` | Modifier la période et des rubriques d'un formulaire en brouillon ou en révision — 409 s'il est approuvé |
| `POST` | `/api/ics/{id}/status` | `ics:update` | Faire changer un formulaire d'état (soumettre, approuver, renvoyer, rouvrir) — 409 si le passage n'est pas permis, ou si le compte approuve ce qu'il a soumis |

## dispatch

| Méthode | Route | Accès | Rôle |
| --- | --- | --- | --- |
| `GET` | `/api/dispatch/needs` | `dispatch:view` | Besoins de la file des incidents que le compte voit : ceux qui attendent d'abord (le plus urgent en tête), puis ceux qui en sont sortis |
| `POST` | `/api/dispatch/needs` | `dispatch:create` | Inscrire un besoin dans la file, pour un incident visible — 404 si l'incident est inconnu ou hors de portée |
| `POST` | `/api/dispatch/needs/{id}/cancel` | `dispatch:create` | Annuler un besoin qui attend, motif à l'appui — 409 s'il est servi (relever l'unité d'abord) ou déjà annulé |
| `POST` | `/api/dispatch/needs/{id}/convoy` | `dispatch:update` | Répondre à un besoin par un convoi : vivres, matériel, évacuation |
| `POST` | `/api/dispatch/needs/{id}/forward` | `dispatch:update` | Transmettre un besoin au niveau au-dessus : PC tactique, PC FAR, COIA ; le PC opérationnel en fait une demande de concours |
| `POST` | `/api/dispatch/needs/{id}/serve` | `unit_assignments:create` | Servir un besoin : affecter une unité libre à l'incident, et sortir le besoin de la file |
| `POST` | `/api/dispatch/needs/{id}/settle` | `dispatch:update` | Régler un besoin sans engager d'unité, et dire ce qui a été fait — réservé au niveau où il attend, ou à un niveau au-dessus |
| `GET` | `/api/dispatch/requests` | `missions:view` | Demandes de moyens de l'entité du compte, avec la réponse reçue |
| `POST` | `/api/dispatch/requests` | `missions:create` | Demander un moyen au nom de son entité, pour un incident visible |
| `POST` | `/api/dispatch/requests/{id}/forward` | `missions:create` | Hôpital de rattachement : transmettre la demande au PC qui conduit l'incident |
| `POST` | `/api/dispatch/requests/{id}/received` | `missions:create` | Le convoi qui répondait à une demande de son entité est arrivé — 409 si aucun convoi n'est en route, ou s'il est déjà arrivé |
| `POST` | `/api/dispatch/requests/{id}/refuse` | `missions:create` | Hôpital de rattachement : refuser la demande d'un de ses hôpitaux de campagne, motif à l'appui |
| `POST` | `/api/dispatch/requests/{id}/settle` | `missions:create` | Hôpital de rattachement : régler la demande d'un de ses hôpitaux de campagne, et dire comment |
| `POST` | `/api/dispatch/requests/{id}/withdraw` | `missions:create` | Retirer une demande de son entité qui attend encore, motif à l'appui — 409 si elle a déjà reçu une réponse |

## Exemple de bout en bout

```bash
TOK=$(curl -s -X POST http://localhost:3005/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"matricule":"m.zraib","password":"<mot de passe du compte de démonstration>"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

curl -s http://localhost:3005/api/orders/summary -H "Authorization: Bearer $TOK"
```

## Chiffres

311 chemins · 404 opérations · 40 groupes.

## Modifier le contrat

1. Modifier le contrôleur (décorateurs `@ApiOperation`, `@RequirePermission`).
2. `npm run contract:sync` — exporte le contrat, met à jour la copie versionnée
   et régénère le client TypeScript consommé par `apps/web` (contrat d'abord :
   jamais de `fetch` écrit à la main). `npm run contract:check` vérifie sans écrire.
3. `npm run docs:api` — régénère ce document.
