# Architecture

Vue d'ensemble technique d'ARGOS : composants, flux de données, frontières et
règles structurantes.

## 1. Composants

```
┌───────────────────────────────────────────────────────────────────────┐
│  apps/web — Poste de commandement (Next.js 15 · React 19 · TS strict) │
│  24 écrans · store Zustand · MapLibre GL · i18n FR/AR/EN (RTL)        │
└───────────────────────────────┬───────────────────────────────────────┘
                                │  client généré depuis l'OpenAPI
                                │  (JAMAIS de fetch écrit à la main)
                                ▼
┌───────────────────────────────────────────────────────────────────────┐
│  apps/api — Monolithe modulaire NestJS (port 3005, préfixe /api)      │
│                                                                        │
│   health · iam · flags · audit · domain · orders                      │
│                                                                        │
│   Gardes globales : JwtAuthGuard → PermissionsGuard  (default-deny)   │
│   Intercepteur global : audit chaîné des mutations                    │
└───────┬───────────────────────────────────────┬───────────────────────┘
        │ DB_DRIVER=memory (défaut)             │ DB_DRIVER=postgres
        ▼                                       ▼
  dépôts in-memory                        PostgreSQL 16 + PostGIS
  + instantané JSON dev                   via Drizzle ORM
  (.dev-data/, git-ignoré)                (infra/compose)
```

**Sources externes** (proxifiées par l'API, jamais appelées depuis le
navigateur — voir [ADR 0002](adr/0002-flux-externes-sismologie-meteo.md)) :
CSEM/EMSC pour la sismologie, Open-Meteo pour la météo.

Le **moteur de langage** de la station (Ollama, ou un serveur compatible
OpenAI comme vLLM) n'est joint que par le module `assistant` de l'API :
aucun navigateur ne connaît son adresse (voir
[ADR 0017](adr/0017-assistant-derriere-le-serveur.md)). Le Copilot y envoie
sa question ; le serveur la lit sur les données que le compte a le droit de
lire et construit lui-même le message du modèle
([ADR 0030](adr/0030-premiere-couche-du-copilot-sur-le-serveur.md)).

## 2. Le contrat d'abord

Règle non négociable : **le frontend ne consomme que le client généré depuis
l'OpenAPI**. Aucun `fetch` écrit à la main vers l'API.

```
apps/api (décorateurs @ApiProperty, DTO)
   │  npm run openapi
   ▼
apps/api/openapi.json
   │  copie
   ▼
packages/api-client/openapi.json
   │  npm run generate  (openapi-typescript)
   ▼
packages/api-client/src/openapi.d.ts        ← source canonique
   │  copie
   ▼
apps/web/src/lib/api-client/openapi.d.ts    ← consommé par le store
```

Conséquence pratique : **toute modification d'un endpoint impose de rejouer
cette chaîne** (`npm run contract:sync` la fait d'un coup), sinon le typecheck du web échoue. La procédure est détaillée
dans [06-developpement.md](06-developpement.md).

## 3. Couches de l'API

Deux styles coexistent, assumés (voir [ADR 0003](adr/0003-module-orders-architecture-hexagonale.md)) :

### Style historique — `domain`, `iam`, `flags`, `audit`

Service NestJS classique. `flags` et `audit` isolent déjà la persistance
derrière une interface de dépôt avec deux implémentations
(`*.memory.repository.ts` / `*.drizzle.repository.ts`) sélectionnées par
`DB_DRIVER`. `domain` et `iam` appellent encore `common/dev-store` directement.

### Style de référence — `orders`

Architecture hexagonale complète, règle de dépendance dirigée vers l'intérieur :

```
http/ · infrastructure/   →   application/   →   ports/   →   domain/
(adaptateurs)                 OrderService     interfaces    règles métier
                                                             (zéro import)
```

Vérifiée mécaniquement par `architecture.spec.ts`. C'est le modèle pour les
modules à venir — méthode et playbook dans
[02-solid-hexagonal.md](02-solid-hexagonal.md).

## 4. Modules de l'API

Vingt-cinq modules NestJS, un dossier par module sous `apps/api/src/modules/`.
Les modules « hexagonaux » séparent `domain/` (règles), `application/` (cas
d'usage), `ports/` (interfaces), `infrastructure/` (adaptateurs) et `http/`
(contrôleurs) ; un test d'architecture (`architecture.spec.ts`) refuse tout
import qui traverserait ces couches dans le mauvais sens.

| Module | Responsabilité | Forme | Persistance |
| --- | --- | --- | --- |
| `health` | sonde publique `/api/health` | contrôleur | — |
| `iam` | authentification (dev HS256 / Keycloak RS256), utilisateurs, rôles, matrice rôle→fonctionnalités, test de couverture des gardes | contrôleurs + services | in-memory + instantané dev |
| `flags` | feature flags par module | port + adaptateurs | mémoire / Drizzle |
| `audit` | journal append-only chaîné + vérification d'intégrité | port + adaptateurs | mémoire / Drizzle |
| `domain` | incidents et sous-incidents, unités, hôpitaux et services (les hôpitaux de campagne ont leur module), abris, morgue/DVI, équipement (chaque changement de stock signalé au journal des mouvements), fil d'événements, comptes rendus, niveau d'alerte, déploiements, visibilité, référence, statistiques ; six contrôleurs (`http/`) et des services par sujet (`domain.service.ts` = état, `domain.types.ts` = contrat, `domain.analytics.ts` = calculs purs, `closing.service.ts` = ce qu'une opération tient encore et ce que sa clôture en fait : chaque module y inscrit sa part, ADR 0061, et celle des militaires quand le PC FAR se retire, ADR 0063) | services + contrôleurs | in-memory + instantané dev |
| `incident-dashboard` | tableau de bord d'UNE opération (lot V-3), et sa chaîne de prise en charge : unités, points de tri, établissements, morgues, abris, trajets des victimes, manques (ADR 0049) | services + contrôleur ; composition pure dans `care-chain.ts` | lecture du domaine, du triage, des hôpitaux de campagne et des missions |
| `signals` | les signalements : ce que voit un responsable ou une cellule, avant qu'une autorité n'en fasse un incident (ADR 0042) |
| `points` | les points d'une opération, écrits par le PC qui la conduit (le PC FAR, ou le PC opérationnel tant qu'il n'y en a pas) : synthèse au COIA, point de situation aux autorités civiles, figés avec les chiffres de l'heure ; événement temps réel `reports` (ADR 0047, 0064) | hexagonal | instantané (`points`) |
| `missions` | la boucle fermée ordre → accusé → compte rendu (ADR 0007), l'empêchement et qui le tranche, l'unité qui change d'incident (ADR 0046) et la fiche qui la nomme (ADR 0071), la réponse par radio d'une unité sans compte (ADR 0096) ; d'autres modules suivent ses transitions par `observe` (la file du répartiteur, ADR 0024) | hexagonal | port + mémoire |
| `orders` | bons de travail : la logistique donne et contrôle, l'unité exécute ou demande ; retards relevés chaque minute, sort des bons à la clôture et au retrait du PC FAR (ADR 0003, 0066) ; le lieu endommagé qu'un bon remet en état (`damageId`, ADR 0095) | hexagonal | port + mémoire / Drizzle |
| `nrbc` | bibliothèque de substances (lot N-3), moteur de panache ATP-45 (ADR 0005) | hexagonal | fichiers de données + mémoire |
| `aviation` | suivi aérien ADS-B, appariement des aéronefs (ADR 0004) | hexagonal | flux OpenSky ou d'exercice |
| `tracking` | moyens suivis au sol : registre des boîtiers FMC920 (liste blanche, écouteur TCP Codec 8/8E, ADR 0008) et des téléphones qui partagent leur position ; moyen lu dans son registre, lecture et réglage par côté (ADR 0067) | hexagonal | mémoire + instantané dev |
| `comms` | centre de communication : les canaux déduits de l'organisation (réseaux, canal commun et canal militaire d'une opération, PC, liaisons entre cellules), canaux privés sur invitation, conversations directes, messages, suppression, partage vers le canal commun, accusés, recherche, annuaire ; chaque lecture dit à quel titre le compte est dans le canal (ADR 0052) | hexagonal | instantané (`comms`) |
| `realtime` | flux SSE (messages, canaux, présence), pièces jointes des communications ; pousse un événement à ceux qu'on lui nomme ; chaque flux porte l'identifiant de son onglet, ce qui dit aux salles vocales quand un onglet a perdu sa liaison | services + contrôleur | disque (`ARGOS_ATTACHMENTS_DIR`) |
| `assistant` | seul chemin vers le moteur de langage : Copilot en flux NDJSON (le serveur lit la question sur les données que le compte peut lire, ADR 0030), brouillon d'incident, synthèses Hospinet, réglages de la station ; le modèle ne tourne que sur demande (ADR 0017), ce qui s'annonce vient de la vigilance (ADR 0086) | hexagonal | réglages dans l'instantané (`assistant`) ; runtime par `LLM_*` |
| `orsec` | tableau ORSEC : déclenchement et levée du plan, organigramme du commandement par échelon, officiers de permanence, main courante en ajout seul (auteur et heure du serveur) ; événement temps réel `orsec` (ADR 0018, 0084) | hexagonal | instantané (`orsec`) |
| `plans` | registre des plans : aléas et régions couverts, actions confiées à une fonction avec leur délai, cycle de vie (brouillon, révision, en vigueur, expiré), version en vigueur figée ; déclenchement pour une opération, avis aux fonctions, actions cochées, levée à la clôture de l'opération, le tout inscrit dans la main courante ORSEC ; événement temps réel `plans` (ADR 0020, 0084) | hexagonal | instantané (`plans`) |
| `triage` | triage de masse : points de tri d'une opération ou d'un hôpital de campagne, une fiche par étiquette (catégorie START, parcours, service nécessaire, observation), lit demandé, réservé ou refusé avant le départ, établissements proposés, lits réservés comptés dans Hospinet, morts et blessés comptés dans le bilan de l'opération (ADR 0096), historique des gestes ; événement temps réel `triage`, alerte `bed` (ADR 0021 et 0048) | hexagonal | instantané (`triage`) |
| `families` | familles hébergées dans un abri (arrivée, départ, transfert annoncé) et demandes de proches : rapprochement des noms, lecture des abris, des victimes et des morgues, relecture chaque minute ; arrivées annoncées à un abri par le terrain, places retenues jusqu'à l'inscription (ADR 0092) ; événement temps réel `families`, alertes `relative` et `arrival` (ADR 0051) | hexagonal | instantanés (`households`, `relatives`, `arrivals`) |
| `releases` | communiqués de presse : circuit brouillon, vérification, approbation, diffusion (ADR 0055) ; recherche de ce qui touche aux militaires, gestes permis à chaque compte, alertes à celui dont c'est le tour |
| `ics` | formulaires ICS : huit types (201 à 214) rattachés à un incident, rubriques propres à chaque type, circuit brouillon → révision → approuvé à deux officiers, renvoi motivé, passages ouverts au compte rendus avec chaque formulaire, brouillon réservé à ceux qui rédigent, formulaire approuvé figé jusqu'à sa réouverture, historique des gestes, portée de l'incident, auteur et heure du serveur ; avis à ceux qui approuvent et à celui qui a écrit, événement temps réel `ics` (ADR 0022, 0093) | hexagonal | instantané (`ics`) |
| `analytics` | retour d'expérience, recalculé à chaque lecture sur treize mois : délai de chaque étape (ordre, acceptation, départ, arrivée ; tri, évacuation, admission) en médiane et neuvième décile avec son nombre de mesures, ce qui revient par région et nature, mois et heures des alertes, délai d'arrivée par région, durée par nature, opérations nommées selon la portée du compte avec leur enseignement ; indicateurs de la station pour le Copilot ; lit le domaine, les missions et le triage sans rien écrire (ADR 0023, 0085) | hexagonal | aucun (calcul) |
| `capacity-history` | relevés de capacité : les totaux de la station (lits, réanimation, hôpitaux de campagne, abris, morgues, effectif, personnel, véhicules) pris tous les quarts d'heure, gardés 48 h, puis un par heure, 14 jours au plus ; le dernier point est l'état du moment ; chaque série selon le droit de lecture de son registre (ADR 0037) | hexagonal | instantané (`capacity-history`) |
| `anticipation` | vigilance : sept aléas comparés à des seuils sourcés, par province et sur sept jours ; plans, unités, lits et abris des régions menacées ; effets d'un séisme et répliques ; capacités projetées à 24 heures ; une vigie relit les sources toutes les 20 minutes et prévient d'un passage en orange ou en rouge (ADR 0083) ; lue aussi par le Copilot, le registre et la fiche d'une opération (ADR 0086) | hexagonal | instantané (`anticipation`, `weather-provinces`) |
| `dispatch` | file du répartiteur : besoins inscrits pour un incident (nature, urgence, objet, point), servis par l'engagement d'une unité (le serveur émet l'ordre) ou par un convoi, finis à l'arrivée du moyen (ADR 0094), réglés, transmis au niveau au-dessus ou refusés avec motif, remis dans la file quand l'ordre est refusé ou annulé, alerte du niveau supérieur sans réponse, historique des gestes, portée de l'incident ; événement temps réel `dispatch` (ADR 0024, 0045) | hexagonal | instantané (`dispatch`) |
| `inventory` | journal des mouvements de stock des parcs d'équipement : entrée, sortie (vers un lieu ou un incident), transfert d'un parc à l'autre, correction d'inventaire avec motif ; le serveur fait varier le stock et note le stock après le mouvement, l'auteur et l'heure ; ajout, changement de quantité et retrait d'un article dans un parc inscrits d'office ; un responsable de parc n'agit que sur le sien ; événement temps réel `inventory` (ADR 0025) | hexagonal | instantané (`inventory`) ; stock dans le domaine |
| `roster` | liste nominative et parc de véhicules de chaque entité (unité, hôpital, abri, site mortuaire) : une fiche par personne (matricule unique, grade, catégorie, fonction, spécialité, compétences, poste, disponibilité) et par véhicule (immatriculation unique, catégorie, modèle, état), mutation dans la même nature d'entité, historique de chaque fiche, engagement en cours ; droits du module de l'entité (`personnel`/`equipment` pour une unité, `hospinet`, `shelters`, `morgue`), un responsable cantonné à la sienne ; événement temps réel `roster` (ADR 0026, 0032) | hexagonal | instantané (`roster`) |
| `engagements` | registre des engagements (`AF-n`) : personnes, véhicules et matériel des parcs engagés sur un incident ouvert, tout le lot ou rien, libérés vers la disponibilité, le repos ou la maintenance, matériel sorti et rentré par le journal du parc ; relève signalée après 12 h ; recherches du personnel (`personnel:view`) et des moyens (`equipment:view`) servies entières ; incident hors de portée masqué ; événement temps réel `engagements` (ADR 0032) | hexagonal | instantané (`engagements`) |
| `field-hospitals` | hôpitaux de campagne : une fiche par hôpital, rattachée à l'établissement qui le déploie (réseau, capacité, position, état, observation, opération servie), occupation déclarée datée et signée, repli seulement à vide puis réouverture, historique de chaque fiche ; le réseau ouvert pour la carte et les synthèses, la fiche d'un établissement avec ce que le compte peut y faire ; un Responsable Hôpital cantonné à son établissement ; événement temps réel `fieldHospitals` (ADR 0027) | hexagonal | instantané (`field-hospitals`) |
| `field-stock` | stock des hôpitaux de campagne : articles et seuils, bons signés (reçu, utilisé, cédé, compté) qui passent en entier ou pas du tout, arrivée d'une demande notée une seule fois ; tenu par celui qui tient la fiche (ADR 0056) | hexagonal | instantané (`field-stock`) |
| `tracings` | périmètres, barrages et itinéraires d'une opération (`TRC-n`) : prévu, en place, levé, histoire signée ; chaque PC tient les siens, gestes permis calculés par le serveur, unité qui tient le barrage tue aux civils à qui elle n'est pas partagée ; événement temps réel `tracings`, alerte `tracing` (ADR 0057) | hexagonal | instantané (`tracings`) |
| `sketches` | croquis de la carte (`CRQ-n`) : repère, texte, flèche, trait, zone, cercle ; lus par leur auteur, son côté ou tous, gestes permis calculés par le serveur, retirés quand l'opération se clôt ; événement temps réel `sketches`, aucune alerte (ADR 0088) | hexagonal | instantané (`sketches`) |
| `logbook` | main courante d'une opération (`MC-n`, numérotée par opération et par côté) : événement, action entreprise, origine, à l'heure des faits ; corrigée avec trace ou rayée avec motif, jamais effacée, figée à la clôture ; lue par son côté, ou par les deux ; événement temps réel `logbook` (ADR 0090) | hexagonal | instantané (`logbook`) |
| `briefings` | briefing d'une opération (`BRF-n`, numéroté par opération et par côté) : six parties signées et figées, retirées avec motif, jamais effacées ; version écrite pour l'autre côté, refusée si elle nomme un moyen qu'il ne voit pas ; événement temps réel `briefings` et avis (ADR 0091) | hexagonal | instantané (`briefings`) |
| `exercises` | mode exercice (`EX-n`) : ouvrir, entrer, fermer avec un bilan, rouvrir, effacer ; l'exercice tourne dans un second processus de la même API, avec ses fichiers et ses jetons, atteint par la porte `/api/exercise-world` ; événement temps réel `exercises`, alerte `exercise` (ADR 0060) | hexagonal | instantané (`exercises`), et `exercices/ex-n/` pour chaque monde |
| `transport` | mouvements de transport : une fiche par mouvement rattachée à un incident (nature, libellé, moyens, véhicules nommés du parc des unités, départ, destination, chargement, durée prévue), prévu → en route → arrivé ou annulé (motif), points de situation (position, temps restant, observation), historique des gestes ; à chaque lecture, avancement, temps restant, retard et position du moment tirée du traceur GPS d'un véhicule, du dernier point ou de l'heure ; itinéraire tracé suivi (`routeId`), ce qui le barre devant lui, alerte `convoy` à ceux qui le conduisent (ADR 0073) ; demande à laquelle il répond, matériel sorti des dépôts et rendu s'il est annulé, convoi militaire discret pour le civil qui l'attend (ADR 0094) ; droits de la répartition, portée de l'incident ; événement temps réel `transport` (ADR 0028) | hexagonal | instantané (`transport`) |
| `voice` | appels du centre de communication, un par canal : qui y est (nom, initiales, micro coupé), entrée, sortie, micro, relais de la mise en relation WebRTC entre deux participants de la même salle ; la voix passe d'un navigateur à l'autre, jamais par l'API ; une place tient tant que l'onglet garde son flux temps réel ; serveurs STUN/TURN et taille des salles lus dans l'environnement ; événements temps réel `voice` et `voiceSignal` (ADR 0029) | hexagonal | mémoire (rien n'est gardé) |
| `damage` | relevé des dommages : une fiche par bâtiment ou ouvrage, rattachée à une opération et à un point (nature, grade EMS-98, état, personnes sans abri, observation), ouverte, réévaluée et corrigée par les agents sur le terrain, historique des évaluations, auteur et heure du serveur ; des sans-abri empêchent la clôture ; le travail qui remet le lieu en état, ouvert dans `orders` (ADR 0095) ; événement temps réel `damage` (ADR 0019, 0092) | hexagonal | instantané (`damage`) |

Transverse : `common/guards` (JWT, permissions, périmètre), `common/decorators`
(`@RequirePermission`, `@SelfService`, `@Public`, `@RequireScope`, `@AuditMeta`),
`common/interceptors` (audit), `shared/permissions.ts` (la matrice) et
`shared/responsibilities.ts` (le rattachement ABAC).

## 5. Sécurité — appliquée côté serveur

Le principe structurant : **le RBAC est appliqué dans l'API ; le frontend ne
fait que *masquer* ce que l'API *refuse* déjà**. Le filtrage côté client n'est
pas un contrôle de sécurité.

- Deux gardes globales, dans l'ordre : `JwtAuthGuard` (authentification) puis
  `PermissionsGuard` (autorisation). Par défaut, tout est refusé.
- Une route sensible déclare `@RequirePermission("module:action")`. Sans la
  permission → **403**. Sans jeton → **401**.
- `@Public()` ouvre explicitement une route (santé, `dev-token`, `login`).
- Le **rôle** est lu dans le jeton ; les **permissions** sont résolues côté
  serveur depuis le rôle — jamais reçues du client.

Détail complet : [04-securite.md](04-securite.md).

## 6. Persistance

| Mode | Activation | Usage |
| --- | --- | --- |
| Mémoire | `DB_DRIVER=memory` (défaut) | développement sans Docker ni base |
| PostgreSQL | `DB_DRIVER=postgres` + `DATABASE_URL` | cible de déploiement |

En mode mémoire, un **instantané JSON** (`apps/api/.dev-data/`, git-ignoré)
fait survivre l'état aux redémarrages. En PostgreSQL, tout l'état est en base :
tables propres pour les comptes, les incidents, l'audit, les drapeaux et les
bons de travail, une ligne par module dans `state_snapshots` pour le reste. Désactivable par `DEV_PERSIST=off`,
ignoré en production et pendant les tests. Réinitialisation : supprimer le
dossier.

Les référentiels embarqués (hôpitaux, bons de démonstration) portent une
**version de seed** : quand le code change, l'instantané écrit avec une version
antérieure est ignoré pour ces collections, sans perdre les incidents et unités
créés.

## 7. Souveraineté

Exigence du `MASTER_PLAN.md` §4.3, appliquée partout :

- aucune police, CDN, analytics ou ressource externe au runtime — tout est
  auto-hébergé (`apps/web/public/fonts`) ;
- les flux externes passent par un **proxy côté API**, avec cache et
  dégradation gracieuse ; le navigateur ne contacte jamais une source tierce ;
- aucune nouvelle dépendance runtime sans ADR ;
- aucun secret dans le dépôt ; `.env.example` sert de gabarit.

**Fond de carte.** Deux origines possibles (`lib/map/tiles.ts`, ADR 0006) :
`external` — tolérée en développement seulement — et `sovereign`, **imposée en
production** quoi que dise l'environnement. L'origine du fond n'est plus
signalée à l'écran : le bandeau « fond de carte externe, non souverain » a été
retiré à la demande de l'état-major, et le mode se lit dans
`NEXT_PUBLIC_MAP_TILES`. Le mode souverain échoue en fermé : sans
`NEXT_PUBLIC_TILES_URL`, la carte est sans fond et le dit. Le serveur est martin (`infra/compose`), qui sert quatre MBTiles
(`sat`, `plan`, `lbl`, `dem`) déposés dans `infra/geo/tiles/` — la procédure de
production de ces fichiers est dans [`infra/geo/README.md`](../infra/geo/README.md).
La CSP n'admet en `img-src`/`connect-src` que l'origine de ce serveur.

## 8. Où aller ensuite

| Sujet | Document |
| --- | --- |
| Processus SOLID / hexagonal, playbook | [02-solid-hexagonal.md](02-solid-hexagonal.md) |
| Endpoints et permissions | [03-api.md](03-api.md) |
| Rôles, permissions, audit | [04-securite.md](04-securite.md) |
| Application web | [05-frontend.md](05-frontend.md) |
| Commandes, tests, conventions | [06-developpement.md](06-developpement.md) |
| Décisions d'architecture | [adr/](adr/README.md) |
| Vision produit et phases | [../MASTER_PLAN.md](../MASTER_PLAN.md) |
